import "server-only";
import { requireUser } from "@/features/auth/session";
import { anyContains, listResult, pageRange } from "@/lib/supabase/list";
import { createClient } from "@/lib/supabase/server";
import { budgetSorts } from "./data";
import type { BudgetFilters } from "./schemas";
import type { SharedBudget } from "./types";

export async function getSharedBudgets(spaceId: string, { status, q, sort, page }: BudgetFilters) {
  await requireUser();
  const supabase = await createClient();
  let query = supabase
    .from("shared_budget_summaries")
    .select("*", { count: "exact" })
    .eq("space_id", spaceId)
    .eq("status", status);
  if (q) query = query.or(anyContains(["name", "category_name"], q));
  const { column, ascending } = budgetSorts[sort];
  const response = await query
    .order(column, { ascending })
    .order("starts_on", { ascending: false })
    .order("id")
    .range(...pageRange(page))
    .overrideTypes<SharedBudget[], { merge: false }>();
  const { rows, total } = listResult(response, "the budgets");
  return { budgets: rows, total };
}
