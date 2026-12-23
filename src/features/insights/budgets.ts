import { type BudgetStatus, budgetStatus } from "../budgets/status.ts";
import type { BudgetInPeriod } from "./types.ts";

export type BudgetUse = BudgetStatus | "unused";

/** In the order they need attention. */
export const budgetUseLabels: Record<BudgetUse, string> = {
  over: "Exceeded budget",
  "near-limit": "Approaching limit",
  "on-track": "Within budget",
  unused: "Unused budget",
};

export type CategoryBudget = {
  id: string;
  name: string;
  amount: number;
  spent: number;
  use: BudgetUse;
  /** How many budgets it adds up, and how many of those went over their own limit. */
  count: number;
  overCount: number;
};

/** One line per category, however many budgets it had in the period. The most used come first. */
export function budgetsByCategory(budgets: BudgetInPeriod[]): CategoryBudget[] {
  const categories = new Map<string, CategoryBudget>();
  for (const { category_id: id, category_name: name, amount, spent } of budgets) {
    const found = categories.get(id) ?? { id, name, amount: 0, spent: 0, use: "unused", count: 0, overCount: 0 };
    found.amount += amount;
    found.spent += spent;
    found.count += 1;
    found.overCount += spent > amount ? 1 : 0;
    found.use = found.spent === 0 ? "unused" : budgetStatus({ spent: found.spent, limit: found.amount });
    categories.set(id, found);
  }
  return [...categories.values()].sort((a, b) => b.spent / b.amount - a.spent / a.amount);
}
