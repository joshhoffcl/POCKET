import type { PaymentMethod } from "./schemas";
import type { SplitMethod } from "./split";

export type Category = { id: string; type: "income" | "expense"; name: string; icon: string };

/** A row of `financial_transactions` with its category. */
export type TransactionRecord = {
  id: string;
  type: "income" | "expense";
  title: string;
  /** Integer centavos, always positive. `type` carries the direction. */
  amount: number;
  category_id: string;
  category: Pick<Category, "name" | "icon">;
  occurred_on: string;
  payment_method: PaymentMethod | null;
  /** The pocket an expense was paid from, or income went into. */
  pocket_id: string | null;
  pocket: { name: string } | null;
  /** The receipt it was made from, or none. */
  receipts: { id: string }[];
  /** The planned day it was recorded for, or none. */
  recurring_occurrences: { is_automatic: boolean }[];
  notes: string;
  /** Set instead of deleting. A voided transaction counts toward nothing. */
  voided_at: string | null;
  created_at: string;
  changes: RecordChange[];
};

/** One edit, from `financial_audit_logs`. */
export type RecordChange = {
  id: string;
  created_at: string;
  changes: Record<string, { from: unknown; to: unknown }>;
};

/** A row of the `shared_transaction_summaries` view. Amounts are in the space's currency, in hundredths. */
export type SharedTransaction = {
  id: string;
  type: "income" | "expense";
  title: string;
  amount: number;
  category_id: string;
  category_name: string;
  category_icon: string;
  occurred_on: string;
  /** Who paid an expense, or received an income. Null once their account is deleted. */
  paid_by: string | null;
  description: string;
  notes: string;
  split_method: SplitMethod | null;
  split_member_ids: string[] | null;
  split_weights: number[] | null;
  created_by: string | null;
  created_at: string;
  voided_at: string | null;
  /** What people still owe whoever paid. */
  outstanding: number;
  status: "unsplit" | "unsettled" | "settled" | "voided";
};

/** One person's part of an expense, from the `shared_split_balances` view. */
export type SplitBalance = {
  id: string;
  member_id: string | null;
  share: number;
  settled: number;
  outstanding: number;
};

export type Settlement = {
  id: string;
  from_member: string | null;
  to_member: string | null;
  amount: number;
  settled_on: string;
  note: string;
  created_by: string | null;
  created_at: string;
  cancelled_at: string | null;
  cancelled_by: string | null;
};

/** What one member owes another over all open splits. */
export type Debt = { from_member: string | null; to_member: string | null; amount: number; expenses: number };
