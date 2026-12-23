import type { Notification } from "./types.ts";

type Linked = Pick<Notification, "type" | "space_id" | "entity_id" | "from_date" | "to_date">;

/** The page a notification is about. */
export function notificationPath({ type, space_id, entity_id, from_date, to_date }: Linked): string {
  const dates = from_date && to_date ? `?period=custom&from=${from_date}&to=${to_date}` : "";
  // Null in a space means the reader can't open it. The list of spaces has the invitations too.
  const path = {
    invitation_received: null,
    removed_from_space: null,
    invitation_accepted: "/members",
    member_joined: "/members",
    member_removed: "/members",
    contribution_recorded: `/goals/${entity_id}`,
    goal_completed: `/goals/${entity_id}`,
    goal_milestone: `/goals/${entity_id}`,
    goal_deadline: `/goals/${entity_id}`,
    savings_reminder: `/goals/${entity_id}`,
    transaction_created: `/transactions/${entity_id}`,
    split_assigned: `/transactions/${entity_id}`,
    split_updated: `/transactions/${entity_id}`,
    settlement_recorded: `/transactions/${entity_id}`,
    budget_near_limit: "/budgets",
    budget_over_limit: "/budgets",
    recurring_upcoming: "/transactions/recurring",
    recurring_due: "/transactions/recurring",
    recurring_recorded: "/transactions",
    recurring_failed: "/transactions/recurring",
    receipt_read: `/transactions/receipts/${entity_id}`,
    summary_money: `/insights${dates}`,
    summary_commitments: "/transactions/recurring",
    summary_goals: `/insights/savings${dates}`,
  }[type];
  if (path === null) return "/spaces";
  return space_id === null ? path : `/spaces/${space_id}${path}`;
}
