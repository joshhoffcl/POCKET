import "server-only";
import { requireUser } from "@/features/auth/session";
import { anyContains, listResult, pageRange } from "@/lib/supabase/list";
import { createClient } from "@/lib/supabase/server";
import { transactionSorts } from "./data";
import type { SharedTransactionFilters } from "./schemas";
import type { Debt, Settlement, SharedTransaction, SplitBalance } from "./types";

export async function getSharedTransactions(
  spaceId: string,
  { type, q, category, member, status, from, to, sort, page }: SharedTransactionFilters,
) {
  await requireUser();
  const supabase = await createClient();
  let query = supabase.from("shared_transaction_summaries").select("*", { count: "exact" }).eq("space_id", spaceId);
  if (type) query = query.eq("type", type);
  if (category) query = query.eq("category_id", category);
  if (status) query = query.eq("status", status);
  // Someone's transactions are the ones they paid or share. The schema only lets a UUID through.
  if (member) query = query.or(`paid_by.eq.${member},split_member_ids.cs.{${member}}`);
  if (from) query = query.gte("occurred_on", from);
  if (to) query = query.lte("occurred_on", to);
  if (q) query = query.or(anyContains(["title", "description", "notes"], q));
  const { column, ascending } = transactionSorts[sort];
  const response = await query
    .order(column, { ascending })
    .order("created_at", { ascending: sort === "oldest" })
    .order("id")
    .range(...pageRange(page))
    .overrideTypes<SharedTransaction[], { merge: false }>();
  const { rows, total } = listResult(response, "the transactions");
  return { transactions: rows, total };
}

/** Null when it doesn't exist in this space, or the user can't see it. */
export async function getSharedTransaction(spaceId: string, id: string): Promise<SharedTransaction | null> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shared_transaction_summaries")
    .select("*")
    .eq("space_id", spaceId)
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<SharedTransaction, { merge: false }>();
  if (error) throw new Error(`Could not load the transaction (${error.code})`);
  return data;
}

/** Everyone's share of an expense, largest first. */
export async function getSplit(transactionId: string): Promise<SplitBalance[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shared_split_balances")
    .select("id, member_id, share, settled, outstanding")
    .eq("transaction_id", transactionId)
    .order("share", { ascending: false })
    .order("id")
    .overrideTypes<SplitBalance[], { merge: false }>();
  if (error) throw new Error(`Could not load the split (${error.code})`);
  return data;
}

/** Newest first, cancelled ones included. */
export async function getSettlements(transactionId: string): Promise<Settlement[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shared_settlements")
    .select("id, from_member, to_member, amount, settled_on, note, created_by, created_at, cancelled_at, cancelled_by")
    .eq("transaction_id", transactionId)
    .order("created_at", { ascending: false })
    .overrideTypes<Settlement[], { merge: false }>();
  if (error) throw new Error(`Could not load the settlements (${error.code})`);
  return data;
}

/** What people owe each other across a space's open splits, largest first. */
export async function getDebts(spaceId: string): Promise<Debt[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shared_debts")
    .select("from_member, to_member, amount, expenses")
    .eq("space_id", spaceId)
    .order("amount", { ascending: false })
    .overrideTypes<Debt[], { merge: false }>();
  if (error) throw new Error(`Could not load the balances (${error.code})`);
  return data;
}
