import type { Frequency } from "@/features/insights/forecast";
import type { PaymentMethod } from "@/features/transactions/schemas";

/** A plan, not a transaction: it counts in no total. */
export type RecurringTransaction = {
  id: string;
  type: "income" | "expense";
  title: string;
  /** Integer centavos. */
  amount: number;
  category_id: string;
  category: { name: string; icon: string };
  payment_method: PaymentMethod | null;
  pocket_id: string | null;
  notes: string;
  every: number;
  unit: Frequency;
  starts_on: string;
  ends_on: string | null;
  /** Recorded on the day without asking. The owner chose this. */
  is_automatic: boolean;
  remind_days: number;
  paused_at: string | null;
  next_on: string | null;
  next_step: number;
};

/** A planned day that has come and still has to be recorded or skipped. */
export type DueItem = {
  id: string;
  due_on: string;
  /** Why it couldn't be recorded by itself. */
  problem: "insufficient_pocket_balance" | "pocket_archived" | "other" | null;
  recurring: Pick<
    RecurringTransaction,
    "type" | "title" | "amount" | "category_id" | "category" | "payment_method" | "pocket_id" | "notes"
  >;
};
