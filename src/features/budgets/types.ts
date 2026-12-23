import type { BudgetPeriod } from "./period";

/** A row of the `budget_summaries` view. Amounts are integer centavos. */
export type BudgetSummary = {
  id: string;
  name: string;
  category_id: string;
  category_name: string;
  category_icon: string;
  /** The limit. */
  amount: number;
  period: BudgetPeriod;
  starts_on: string;
  /** Last day, included. */
  ends_on: string;
  /** Added up from the category's expenses in the period, voided ones left out. */
  spent: number;
  status: "current" | "upcoming" | "past" | "archived";
};

/** A row of the `shared_budget_summaries` view. Amounts are in the space's currency, in hundredths. */
export type SharedBudget = BudgetSummary & {
  /** Who paid the expenses it measures. */
  spender_ids: string[];
};
