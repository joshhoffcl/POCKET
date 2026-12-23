"use server";

import type { z } from "zod";
import { requireUser } from "@/features/auth/session";
import { type FormState, invalidFields } from "@/lib/form-state";
import { saveResult } from "@/lib/supabase/save-result";
import { createClient } from "@/lib/supabase/server";
import { formValues, recordId } from "@/lib/validation";
import { transactionSchema } from "./schemas";

const toColumns = (transaction: z.output<typeof transactionSchema>) => ({
  type: transaction.type,
  title: transaction.title,
  amount: transaction.amount,
  category_id: transaction.categoryId,
  occurred_on: transaction.date,
  payment_method: transaction.paymentMethod,
  pocket_id: transaction.pocketId,
  notes: transaction.notes,
});

export async function addTransaction(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = transactionSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase
    .from("financial_transactions")
    .insert({ id: parsed.data.id, ...toColumns(parsed.data) });
  return saveResult(
    error,
    parsed.data.type === "income" ? "Income recorded." : "Expense recorded.",
    "The transaction wasn’t saved.",
  );
}

export async function updateTransaction(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = transactionSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase
    .from("financial_transactions")
    .update(toColumns(parsed.data))
    .eq("id", parsed.data.id)
    .select("id")
    .single();
  return saveResult(error, "Transaction updated.", "Your changes weren’t saved.");
}

export async function voidTransaction(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const id = recordId.safeParse(formData.get("id"));
  if (!id.success) return { status: "error", message: "This no longer exists. Reload the page." };

  const supabase = await createClient();
  // The database sets the real time and keeps every other column as it was.
  const { error } = await supabase
    .from("financial_transactions")
    .update({ voided_at: new Date().toISOString() })
    .eq("id", id.data)
    .select("id")
    .single();
  return saveResult(error, "Transaction voided.", "The transaction wasn’t voided.");
}
