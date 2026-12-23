"use server";

import type { z } from "zod";
import { requireUser } from "@/features/auth/session";
import { type FormState, invalidFields } from "@/lib/form-state";
import { saveResult } from "@/lib/supabase/save-result";
import { createClient } from "@/lib/supabase/server";
import { formValues, recordId } from "@/lib/validation";
import { budgetSchema } from "./schemas";

const unknownRecord: FormState = { status: "error", message: "This no longer exists. Reload the page." };

const toColumns = (budget: z.output<typeof budgetSchema>) => ({
  name: budget.name,
  category_id: budget.categoryId,
  amount: budget.amount,
  starts_on: budget.startsOn,
  ends_on: budget.endsOn,
});

export async function createBudget(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = budgetSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.from("budgets").insert({ id: parsed.data.id, ...toColumns(parsed.data) });
  return saveResult(error, "Budget created.", "The budget wasn’t saved.");
}

export async function updateBudget(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = budgetSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase
    .from("budgets")
    .update(toColumns(parsed.data))
    .eq("id", parsed.data.id)
    .select("id")
    .single();
  return saveResult(error, "Budget updated.", "Your changes weren’t saved.");
}

export async function archiveBudget(_: FormState, formData: FormData): Promise<FormState> {
  return setArchivedAt(formData, new Date().toISOString(), "Budget archived.", "The budget wasn’t archived.");
}

export async function restoreBudget(_: FormState, formData: FormData): Promise<FormState> {
  return setArchivedAt(formData, null, "Budget restored.", "The budget wasn’t restored.");
}

async function setArchivedAt(formData: FormData, archivedAt: string | null, saved: string, failed: string) {
  await requireUser();
  const id = recordId.safeParse(formData.get("id"));
  if (!id.success) return unknownRecord;
  const supabase = await createClient();
  const { error } = await supabase
    .from("budgets")
    .update({ archived_at: archivedAt })
    .eq("id", id.data)
    .select("id")
    .single();
  return saveResult(error, saved, failed);
}

/** Removes the limit only. The transactions it measured stay, and the audit log keeps the budget. */
export async function deleteBudget(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const id = recordId.safeParse(formData.get("id"));
  if (!id.success) return unknownRecord;
  const supabase = await createClient();
  const { error } = await supabase.from("budgets").delete().eq("id", id.data).select("id").single();
  return saveResult(error, "Budget deleted.", "The budget wasn’t deleted.");
}
