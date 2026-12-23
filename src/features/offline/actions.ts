"use server";

import { requireUser } from "@/features/auth/session";
import { addTransaction } from "@/features/transactions/actions";
import { transactionSchema } from "@/features/transactions/schemas";
import { formatDate } from "@/lib/dates";
import { formatPeso } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

export type Sent =
  | { state: "saved" }
  /** Someone else logged in since. Nothing was saved, and the draft stays with its owner. */
  | { state: "other-account" }
  | { state: "problem"; message: string; canAccept: boolean };

const problem = (message: string, canAccept = false): Sent => ({ state: "problem", message, canAccept });

/** Saves a transaction that was written down offline, for the account it was written with only. */
export async function sendDraft(owner: string, values: Record<string, string>, isAccepted: boolean): Promise<Sent> {
  const user = await requireUser();
  if (owner !== user.id) return { state: "other-account" };
  const parsed = transactionSchema.safeParse(values);
  if (!parsed.success) return problem(parsed.error.issues[0].message);
  const draft = parsed.data;

  const supabase = await createClient();
  // Every value here has passed the schema.
  const { data, error } = await supabase
    .from("financial_transactions")
    .select("*")
    .or(
      `id.eq.${draft.id},and(type.eq.${draft.type},amount.eq.${draft.amount},occurred_on.eq.${draft.date},voided_at.is.null)`,
    )
    .limit(50);
  if (error) throw new Error(`Could not compare a draft (${error.code})`);
  const describe = (row: (typeof data)[number]) =>
    `“${row.title}”, ${formatPeso(row.amount)} on ${formatDate(row.occurred_on)}`;

  const saved = data.find(({ id }) => id === draft.id);
  if (saved) {
    const isSame =
      saved.type === draft.type &&
      saved.title === draft.title &&
      saved.amount === draft.amount &&
      saved.category_id === draft.categoryId &&
      saved.occurred_on === draft.date &&
      saved.payment_method === draft.paymentMethod &&
      saved.pocket_id === draft.pocketId &&
      saved.notes === draft.notes;
    return isSame
      ? { state: "saved" }
      : problem(`It was already saved as ${describe(saved)}. Change it in Transactions, then remove this copy.`);
  }
  if (data.length > 0 && !isAccepted) {
    return problem(`${describe(data[0])} is already recorded. Save this too only if it’s another one.`, true);
  }

  const formData = new FormData();
  Object.entries(values).forEach(([name, value]) => formData.set(name, value));
  const { status, message } = await addTransaction({}, formData);
  return status === "success" ? { state: "saved" } : problem(message ?? "It wasn’t saved. Check it and try again.");
}
