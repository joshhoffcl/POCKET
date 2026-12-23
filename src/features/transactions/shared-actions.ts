"use server";

import type { output } from "zod";
import { requireUser } from "@/features/auth/session";
import { getSpace } from "@/features/spaces/data";
import { type FormState, invalidFields } from "@/lib/form-state";
import { type Currency, formatMoney } from "@/lib/money";
import { saveResult } from "@/lib/supabase/save-result";
import { createClient } from "@/lib/supabase/server";
import { formValues, recordId } from "@/lib/validation";
import { settlementSchema, sharedTransactionSchema } from "./schemas";
import { readSplit } from "./split";

// Transactions of a Shared Space. The database decides who may record, edit, void and settle, and works out
// every share. These actions check the form, pass it on, and explain the answer.

const unknownRecord: FormState = { status: "error", message: "This no longer exists. Reload the page." };
const notInSpace: FormState = { status: "error", message: "You’re not in this space any more. Reload the page." };

export async function addSharedTransaction(_: FormState, formData: FormData): Promise<FormState> {
  const form = await readForm(formData);
  if (form.problem) return form.problem;
  const { transaction, columns, currency } = form;
  const supabase = await createClient();
  const { error } = await supabase
    .from("shared_transactions")
    .insert({ id: transaction.id, space_id: transaction.spaceId, ...columns });
  return saveResult(
    error,
    transaction.type === "income" ? "Income recorded." : "Expense recorded.",
    "The transaction wasn’t saved.",
    currency,
  );
}

export async function updateSharedTransaction(_: FormState, formData: FormData): Promise<FormState> {
  const form = await readForm(formData);
  if (form.problem) return form.problem;
  const { transaction, columns, currency } = form;
  const supabase = await createClient();
  const { error } = await supabase
    .from("shared_transactions")
    .update(columns)
    .eq("id", transaction.id)
    .eq("space_id", transaction.spaceId)
    .select("id")
    .single();
  return saveResult(error, "Transaction updated.", "Your changes weren’t saved.", currency);
}

async function readForm(formData: FormData) {
  await requireUser();
  const parsed = sharedTransactionSchema.safeParse(formValues(formData));
  if (!parsed.success) return { problem: invalidFields(parsed.error) };
  const transaction = parsed.data;
  const space = await getSpace(transaction.spaceId);
  if (!space) return { problem: notInSpace };
  const split = splitColumns(transaction, space.currency);
  if (split.problem !== undefined) {
    return { problem: { status: "error", errors: { split: [split.problem] } } satisfies FormState };
  }
  return {
    transaction,
    currency: space.currency,
    columns: {
      type: transaction.type,
      title: transaction.title,
      amount: transaction.amount,
      category_id: transaction.categoryId,
      occurred_on: transaction.date,
      paid_by: transaction.paidBy,
      description: transaction.description,
      notes: transaction.notes,
      ...split.columns,
    },
  };
}

function splitColumns({ type, amount, split }: output<typeof sharedTransactionSchema>, currency: Currency) {
  if (!split || type === "income") {
    return { columns: { split_method: null, split_member_ids: null, split_weights: null } };
  }
  const values = split.people.map((person) => person.value);
  const { weights, problem } = readSplit(split.method, values, amount, (centavos) => formatMoney(centavos, currency));
  if (problem !== undefined) return { problem };
  const members = split.people.map((person) => person.id);
  return { columns: { split_method: split.method, split_member_ids: members, split_weights: weights } };
}

export async function voidSharedTransaction(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const id = recordId.safeParse(formData.get("id"));
  if (!id.success) return unknownRecord;
  const supabase = await createClient();
  // The database sets the real time and keeps every other column as it was.
  const { error } = await supabase
    .from("shared_transactions")
    .update({ voided_at: new Date().toISOString() })
    .eq("id", id.data)
    .select("id")
    .single();
  return saveResult(error, "Transaction voided.", "The transaction wasn’t voided.");
}

/** Notes that someone paid the payer back. No money moves. */
export async function recordSettlement(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = settlementSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);
  const settlement = parsed.data;
  const space = await getSpace(settlement.spaceId);
  if (!space) return notInSpace;
  const supabase = await createClient();
  const { error } = await supabase.from("shared_settlements").insert({
    id: settlement.id,
    space_id: space.id,
    transaction_id: settlement.transactionId,
    from_member: settlement.fromMember,
    amount: settlement.amount,
    settled_on: settlement.date,
    note: settlement.note,
  });
  return saveResult(error, "Settlement recorded.", "The settlement wasn’t saved.", space.currency);
}

export async function cancelSettlement(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const id = recordId.safeParse(formData.get("id"));
  if (!id.success) return unknownRecord;
  const supabase = await createClient();
  const { error } = await supabase
    .from("shared_settlements")
    .update({ cancelled_at: new Date().toISOString() })
    .eq("id", id.data)
    .select("id")
    .single();
  return saveResult(error, "Settlement cancelled.", "The settlement wasn’t cancelled.");
}
