import "server-only";
import { requireUser } from "@/features/auth/session";
import { anyContains, listResult, pageRange } from "@/lib/supabase/list";
import { createClient } from "@/lib/supabase/server";
import type { BudgetFilters } from "./schemas";
import type { BudgetSummary } from "./types";

export const budgetSorts = {
  used: { column: "share_used", ascending: false },
  period: { column: "starts_on", ascending: false },
  amount: { column: "amount", ascending: false },
} as const;

export async function getBudgets({ status, q, sort, page }: BudgetFilters) {
  await requireUser();
  const supabase = await createClient();
  let query = supabase.from("budget_summaries").select("*", { count: "exact" }).eq("status", status);
  if (q) query = query.or(anyContains(["name", "category_name"], q));
  const { column, ascending } = budgetSorts[sort];
  const response = await query
    .order(column, { ascending })
    .order("starts_on", { ascending: false })
    .order("id")
    .range(...pageRange(page))
    .overrideTypes<BudgetSummary[], { merge: false }>();
  const { rows, total } = listResult(response, "your budgets");
  return { budgets: rows, total };
}
