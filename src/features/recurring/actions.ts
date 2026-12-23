"use server";

import type { z } from "zod";
import { requireUser } from "@/features/auth/session";
import { transactionSchema } from "@/features/transactions/schemas";
import { type FormState, invalidFields } from "@/lib/form-state";
import { saveResult } from "@/lib/supabase/save-result";
import { createClient } from "@/lib/supabase/server";
import { formValues, recordId } from "@/lib/validation";
import { recurringSchema } from "./schemas";

const unknownRecord: FormState = { status: "error", message: "This no longer exists. Reload the page." };

const toColumns = (plan: z.output<typeof recurringSchema>) => ({
  type: plan.type,
  title: plan.title,
  amount: plan.amount,
  category_id: plan.categoryId,
  payment_method: plan.paymentMethod,
  pocket_id: plan.pocketId,
  notes: plan.notes,
  every: plan.every,
  unit: plan.unit,
  starts_on: plan.startsOn,
  ends_on: plan.endsOn,
  remind_days: plan.remindDays,
  is_automatic: plan.mode === "automatic",
});

export async function addRecurring(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = recurringSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.from("recurring_transactions").insert({ id: parsed.data.id, ...toColumns(parsed.data) });
  return saveResult(error, "Recurring transaction planned.", "The recurring transaction wasn’t saved.");
}

export async function updateRecurring(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = recurringSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase
    .from("recurring_transactions")
    .update(toColumns(parsed.data))
    .eq("id", parsed.data.id)
    .select("id")
    .single();
  return saveResult(error, "Recurring transaction updated.", "Your changes weren’t saved.");
}

/** Pauses a plan, or resumes it from the next planned day on. */
export async function pauseRecurring(id: string, isPaused: boolean): Promise<FormState> {
  await requireUser();
  const parsed = recordId.safeParse(id);
  if (!parsed.success) return unknownRecord;
  const supabase = await createClient();
  const { error } = await supabase
    .from("recurring_transactions")
    .update({ paused_at: isPaused ? new Date().toISOString() : null })
    .eq("id", parsed.data)
    .select("id")
    .single();
  return saveResult(error, isPaused ? "Paused. Nothing comes due until you resume it." : "Resumed.", "Nothing changed.");
}

export async function deleteRecurring(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const id = recordId.safeParse(formData.get("id"));
  if (!id.success) return unknownRecord;
  const supabase = await createClient();
  const { error } = await supabase.from("recurring_transactions").delete().eq("id", id.data).select("id").single();
  return saveResult(error, "Recurring transaction deleted.", "It wasn’t deleted.");
}

/** Records a due item as a transaction, after its owner checked it. */
export async function recordDueItem(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = transactionSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);
  const { id, type, title, amount, categoryId, date, paymentMethod, pocketId, notes } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("record_occurrence", {
    occurrence: id,
    title,
    amount,
    category_id: categoryId,
    occurred_on: date,
    // The generated types don't know that these arguments take null.
    payment_method: paymentMethod as string,
    pocket_id: pocketId as string,
    notes,
  });
  // Sent again, or from another tab, maybe with another amount. What was recorded first stays.
  const isRepeat = error?.code === "23505";
  const recorded = type === "income" ? "Income recorded." : "Expense recorded.";
  return saveResult(
    error,
    isRepeat ? "This was already recorded, so nothing was added." : recorded,
    "The transaction wasn’t saved.",
  );
}

export async function skipDueItem(id: string): Promise<FormState> {
  await requireUser();
  const parsed = recordId.safeParse(id);
  if (!parsed.success) return unknownRecord;
  const supabase = await createClient();
  const { error } = await supabase
    .from("recurring_occurrences")
    .update({ status: "skipped" })
    .eq("id", parsed.data)
    .select("id")
    .single();
  // The updated row stays readable, so no row means it was no longer waiting.
  return saveResult(error, "Skipped. Nothing was recorded.", "It wasn’t skipped.");
}
