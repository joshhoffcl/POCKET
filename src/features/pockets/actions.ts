"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/features/auth/session";
import { type FormState, invalidFields } from "@/lib/form-state";
import { saveResult } from "@/lib/supabase/save-result";
import { createClient } from "@/lib/supabase/server";
import { formValues, recordId } from "@/lib/validation";
import { newPocketSchema, pocketMoveSchema, pocketSchema } from "./schemas";

const unknownRecord: FormState = { status: "error", message: "This no longer exists. Reload the page." };

export async function createPocket(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = newPocketSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);
  const pocket = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_money_pocket", {
    pocket_id: pocket.id,
    name: pocket.name,
    description: pocket.description,
    color: pocket.color,
    icon: pocket.icon,
    target_amount: pocket.targetAmount ?? undefined,
    allow_overspend: pocket.overspending,
    initial_amount: pocket.initialAmount ?? undefined,
  });
  return saveResult(error, "Pocket created.", "The pocket wasn’t saved.");
}

export async function updatePocket(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = pocketSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);
  const pocket = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from("money_pockets")
    .update({
      name: pocket.name,
      description: pocket.description,
      color: pocket.color,
      icon: pocket.icon,
      target_amount: pocket.targetAmount,
      allow_overspend: pocket.overspending,
    })
    .eq("id", pocket.id)
    .select("id")
    .single();
  return saveResult(error, "Pocket updated.", "Your changes weren’t saved.");
}

export async function archivePocket(_: FormState, formData: FormData): Promise<FormState> {
  return setArchivedAt(formData, new Date().toISOString(), "Pocket archived.", "The pocket wasn’t archived.");
}

export async function restorePocket(_: FormState, formData: FormData): Promise<FormState> {
  return setArchivedAt(formData, null, "Pocket restored.", "The pocket wasn’t restored.");
}

async function setArchivedAt(formData: FormData, archivedAt: string | null, saved: string, failed: string) {
  await requireUser();
  const id = recordId.safeParse(formData.get("id"));
  if (!id.success) return unknownRecord;
  const supabase = await createClient();
  const { error } = await supabase
    .from("money_pockets")
    .update({ archived_at: archivedAt })
    .eq("id", id.data)
    .select("id")
    .single();
  return saveResult(error, saved, failed);
}

/** Only for pockets without history. The database refuses the rest. */
export async function deletePocket(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const id = recordId.safeParse(formData.get("id"));
  if (!id.success) return unknownRecord;

  const supabase = await createClient();
  const { error } = await supabase.from("money_pockets").delete().eq("id", id.data).select("id").single();
  if (error?.code === "23503") {
    return { status: "error", message: "This pocket has money history, so it can’t be deleted. Archive it instead." };
  }
  if (error) return saveResult(error, "", "The pocket wasn’t deleted.");
  // The pocket's own page can't be refreshed once the pocket is gone. It navigates away instead.
  if (formData.get("leaving") !== "1") revalidatePath("/", "layout");
  return { status: "success", message: "Pocket deleted." };
}

/** Adds money, takes it out, or moves it to another pocket. Each is a single row, so none can be half done. */
export async function movePocketMoney(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = pocketMoveSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);
  const { id, kind, pocketId, otherPocketId, amount, date, note } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.from("pocket_entries").insert({
    id,
    from_pocket_id: kind === "add" ? null : pocketId,
    to_pocket_id: kind === "add" ? pocketId : kind === "transfer" ? otherPocketId : null,
    amount,
    entry_date: date,
    note,
  });
  const saved = { add: "Money added.", "take-out": "Money taken out.", transfer: "Transfer recorded." }[kind];
  return saveResult(error, saved, "Nothing was moved.");
}
