import type { GoalCategory } from "./schemas";

/** A row of the `savings_goal_summaries` view. Amounts are integer centavos, worked out from the entries. */
export type GoalSummary = {
  id: string;
  name: string;
  target_amount: number;
  target_date: string | null;
  description: string;
  category: GoalCategory;
  icon: string;
  cover_path: string | null;
  archived_at: string | null;
  created_at: string;
  balance: number;
  /** Never below zero. */
  remaining: number;
  /** 0 to 100. */
  progress: number;
  status: "active" | "completed" | "archived";
  /** Includes reversals. A goal can only be deleted at zero. */
  entry_count: number;
};

export type GoalWithCover = GoalSummary & { coverUrl: string | null };

/** What one person has in a shared goal. No id once their account is deleted. */
export type GoalContribution = { contributor_id: string | null; amount: number };

/** A row of the `savings_goal_history` view: one per entry a person made. */
export type GoalEntry = {
  id: string;
  goal_id: string;
  goal_name: string;
  goal_archived: boolean;
  type: "deposit" | "withdrawal";
  amount: number;
  entry_date: string;
  note: string;
  created_at: string;
  /** The entry this one replaced. */
  corrects_id: string | null;
  status: "recorded" | "reversed" | "corrected";
  cancelled_at: string | null;
};

/** A row of the `shared_goal_history` view. */
export type SharedGoalEntry = GoalEntry & {
  contributor_id: string | null;
  /** Differs from the contributor when an owner or admin corrected the entry. */
  created_by: string | null;
};

/** A row of `savings_reminders`. It only reminds: the amount is never recorded by itself. */
export type SavingsReminder = { amount: number | null; unit: "day" | "week" | "month"; starts_on: string; next_on: string };
