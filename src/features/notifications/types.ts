import type { Currency } from "@/lib/money";

/** The same list is a check constraint on `notifications.type`. */
export type NotificationType =
  | "invitation_received"
  | "invitation_accepted"
  | "member_joined"
  | "member_removed"
  | "removed_from_space"
  | "contribution_recorded"
  | "goal_completed"
  | "goal_milestone"
  | "goal_deadline"
  | "transaction_created"
  | "split_assigned"
  | "split_updated"
  | "settlement_recorded"
  | "budget_near_limit"
  | "budget_over_limit"
  | "recurring_upcoming"
  | "recurring_due"
  | "recurring_recorded"
  | "recurring_failed"
  | "savings_reminder"
  | "receipt_read"
  | "summary_money"
  | "summary_commitments"
  | "summary_goals";

export type Notification = {
  id: string;
  type: NotificationType;
  /** Null when it is about the person's own records. */
  space_id: string | null;
  entity_id: string | null;
  text: string;
  amount: number | null;
  /** The days a summary is about. */
  from_date: string | null;
  to_date: string | null;
  read_at: string | null;
  created_at: string;
  /** Null for people outside the space, such as someone who was just invited. */
  shared_spaces: { name: string; currency: Currency } | null;
};
