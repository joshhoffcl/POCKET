import "server-only";
import { cache } from "react";
import { requireUser } from "@/features/auth/session";
import { anyContains, containsPattern, listResult, pageRange } from "@/lib/supabase/list";
import { createClient } from "@/lib/supabase/server";
import type { TransactionFilters } from "./schemas";
import type { Category, RecordChange, TransactionRecord } from "./types";

export const transactionSorts = {
  newest: { column: "occurred_on", ascending: false },
  oldest: { column: "occurred_on", ascending: true },
  largest: { column: "amount", ascending: false },
  smallest: { column: "amount", ascending: true },
} as const;

/** The built-in categories, in display order. */
export const getCategories = cache(async (): Promise<Category[]> => {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transaction_categories")
    .select("id, type, name, icon")
    .order("type")
    .order("position")
    .overrideTypes<Category[], { merge: false }>();
  if (error) throw new Error(`Could not load the categories (${error.code})`);
  return data;
});

/** One page of transactions, with the edits made to each. */
export async function getTransactions({ type, q, category, from, to, sort, page }: TransactionFilters) {
  await requireUser();
  const supabase = await createClient();
  let query = supabase
    .from("financial_transactions")
    .select("*, category:transaction_categories(name, icon), pocket:money_pockets(name), receipts(id), recurring_occurrences(is_automatic)", { count: "exact" });
  if (type) query = query.eq("type", type);
  if (category) query = query.eq("category_id", category);
  if (from) query = query.gte("occurred_on", from);
  if (to) query = query.lte("occurred_on", to);
  if (q) query = query.or(anyContains(["title", "notes"], q));
  const { column, ascending } = transactionSorts[sort];
  const response = await query
    .order(column, { ascending })
    .order("created_at", { ascending: sort === "oldest" })
    .order("id")
    .range(...pageRange(page))
    .overrideTypes<Omit<TransactionRecord, "changes">[], { merge: false }>();
  const { rows, total } = listResult(response, "your transactions");
  const changes = await getChanges(rows.map((row) => row.id));
  return { transactions: rows.map((row) => ({ ...row, changes: changes.get(row.id) ?? [] })), total };
}

/** Income and expenses for a period or a search. Voided transactions never count. */
export async function getTransactionTotals({
  from,
  to,
  category,
  q,
}: Partial<Pick<TransactionFilters, "from" | "to" | "category" | "q">>) {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("transaction_totals", {
      from_date: from || undefined,
      to_date: to || undefined,
      category: category || undefined,
      search_pattern: q ? containsPattern(q) : undefined,
    })
    .single();
  if (error) throw new Error(`Could not add up your transactions (${error.code})`);
  return data;
}

/** Earlier versions, newest first. Voiding is left out because the transaction shows that itself. */
async function getChanges(ids: string[]): Promise<Map<string, RecordChange[]>> {
  if (ids.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("financial_audit_logs")
    .select("id, record_id, created_at, changes")
    .in("record_id", ids)
    .eq("action", "update")
    .is("changes->voided_at", null)
    .order("created_at", { ascending: false })
    .overrideTypes<(RecordChange & { record_id: string })[], { merge: false }>();
  if (error) throw new Error(`Could not load the edit history (${error.code})`);
  return Map.groupBy(data, (change) => change.record_id);
}
