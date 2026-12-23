import type { PocketShade } from "./schemas";

/** A row of the `money_pocket_summaries` view. Amounts are integer centavos. */
export type PocketSummary = {
  id: string;
  name: string;
  description: string;
  color: PocketShade;
  icon: string;
  target_amount: number | null;
  /** Lets expenses take the pocket below zero. */
  allow_overspend: boolean;
  archived_at: string | null;
  created_at: string;
  /** Money put in and not taken back out. */
  allocated: number;
  spent: number;
  /** `allocated` less `spent`. */
  balance: number;
  /** A pocket can only be deleted without any. */
  has_history: boolean;
};

/** Enough to choose a pocket from a list. */
export type PocketOption = Pick<PocketSummary, "id" | "name" | "balance" | "archived_at">;

/** A row of the `pocket_activity` view. */
export type PocketActivity = {
  id: string;
  kind: "added" | "taken_out" | "transfer" | "income" | "expense";
  /** Positive is money into the pocket, negative is money out. */
  amount: number;
  day: string;
  note: string;
  created_at: string;
  other_pocket_id: string | null;
  other_pocket_name: string | null;
  /** The transaction's own columns, for income and expenses. */
  title: string | null;
  category_name: string | null;
  category_icon: string | null;
  voided_at: string | null;
};

/** The result of `money_position()`: every recorded peso, by where it is now. */
export type MoneyPosition = {
  income: number;
  expenses: number;
  in_goals: number;
  in_pockets: number;
  /** Below zero when more was set aside than was recorded as income. */
  unassigned: number;
};
