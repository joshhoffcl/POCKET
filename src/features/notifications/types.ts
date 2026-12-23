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
  | "transaction_created"
  | "split_updated"
  | "settlement_recorded"
  | "budget_near_limit"
  | "budget_over_limit";

export type Notification = {
  id: string;
  type: NotificationType;
  space_id: string;
  entity_id: string | null;
  text: string;
  amount: number | null;
  read_at: string | null;
  created_at: string;
  /** Null for people outside the space, such as someone who was just invited. */
  shared_spaces: { name: string; currency: Currency } | null;
};
