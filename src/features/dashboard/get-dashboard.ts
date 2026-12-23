import "server-only";
import { requireUser } from "@/features/auth/session";
import type { BudgetSummary } from "@/features/budgets/types";
import type { GoalSummary } from "@/features/goals/types";
import { getMoneyPosition } from "@/features/pockets/data";
import type { PocketSummary } from "@/features/pockets/types";
import { getTransactionTotals } from "@/features/transactions/data";
import type { TransactionRecord } from "@/features/transactions/types";
import type { MonthPeriod } from "@/lib/dates";
import { listResult } from "@/lib/supabase/list";
import { createClient } from "@/lib/supabase/server";

export type SavingsShare = Pick<GoalSummary, "id" | "name" | "balance">;
export type DashboardGoal = Pick<
  GoalSummary,
  "id" | "name" | "balance" | "target_amount" | "target_date" | "status"
>;
export type DashboardBudget = Pick<BudgetSummary, "id" | "name" | "amount" | "spent">;
export type DashboardPocket = Pick<PocketSummary, "id" | "name" | "color" | "icon" | "balance">;
export type DashboardTransaction = Pick<
  TransactionRecord,
  "id" | "type" | "title" | "amount" | "occurred_on" | "category" | "pocket"
>;

/** Every total is added up by the database, with the same views and functions the full pages use. */
export async function getDashboard({ from, to, previousFrom, previousTo }: MonthPeriod) {
  await requireUser();
  const supabase = await createClient();
  const [position, cashFlow, previousCashFlow, savings, transactions, goals, budgets, pockets] = await Promise.all([
    getMoneyPosition(),
    getTransactionTotals({ from, to }),
    getTransactionTotals({ from: previousFrom, to: previousTo }),
    supabase
      .from("savings_goal_summaries")
      .select("id, name, balance", { count: "exact" })
      .is("archived_at", null)
      .gt("balance", 0)
      .order("balance", { ascending: false })
      .order("id")
      .limit(4)
      .overrideTypes<SavingsShare[], { merge: false }>(),
    supabase
      .from("financial_transactions")
      .select(
        "id, type, title, amount, occurred_on, category:transaction_categories(name, icon), pocket:money_pockets(name)",
      )
      .is("voided_at", null)
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .limit(5)
      .overrideTypes<DashboardTransaction[], { merge: false }>(),
    supabase
      .from("savings_goal_summaries")
      .select("id, name, balance, target_amount, target_date, status")
      .eq("status", "active")
      .order("target_date", { nullsFirst: false })
      .order("id")
      .limit(4)
      .overrideTypes<DashboardGoal[], { merge: false }>(),
    supabase
      .from("budget_summaries")
      .select("id, name, amount, spent")
      .eq("status", "current")
      .order("share_used", { ascending: false })
      .order("id")
      .limit(4)
      .overrideTypes<DashboardBudget[], { merge: false }>(),
    supabase
      .from("money_pocket_summaries")
      .select("id, name, color, icon, balance")
      .is("archived_at", null)
      .order("balance", { ascending: false })
      .order("id")
      .limit(4)
      .overrideTypes<DashboardPocket[], { merge: false }>(),
  ]);
  const largestSavings = listResult(savings, "your savings");
  return {
    position,
    cashFlow,
    previousCashFlow,
    /** The goals holding the most, largest first, and how many hold anything. */
    savings: { largest: largestSavings.rows, goalCount: largestSavings.total },
    transactions: listResult(transactions, "your transactions").rows,
    goals: listResult(goals, "your goals").rows,
    budgets: listResult(budgets, "your budgets").rows,
    pockets: listResult(pockets, "your pockets").rows,
  };
}
