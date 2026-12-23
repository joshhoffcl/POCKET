/** What can be turned off. The same keys are a check constraint on `notification_settings.muted`. */
export const topics = {
  budgets: { label: "Budgets", hint: "At 50, 75, 90 and 100% of a budget, once each." },
  goals: { label: "Savings goals", hint: "At a quarter, half, three quarters and all of a goal, and before its target date." },
  recurring: { label: "Recurring transactions", hint: "When one is coming up, is due, or was recorded automatically." },
  receipts: { label: "Receipts", hint: "When a photo has been read." },
  shared_members: { label: "Members", hint: "Who joined or left. Invitations to you always arrive." },
  shared_transactions: { label: "Transactions", hint: "What others added." },
  shared_splits: { label: "Splits and settlements", hint: "What you owe, and what was settled with you." },
  shared_goals: { label: "Shared goals", hint: "What others added, and how far the goal is." },
  shared_budgets: { label: "Shared budgets", hint: "When a budget is close to its limit or over it." },
} as const;

export type Topic = keyof typeof topics;

export const topicGroups: [title: string, topics: Topic[]][] = [
  ["Your own records", ["budgets", "goals", "recurring", "receipts"]],
  ["Shared Spaces", ["shared_members", "shared_transactions", "shared_splits", "shared_goals", "shared_budgets"]],
];

/** The same list is a check constraint on `summary_schedules.kind`. */
export const summaryKinds = {
  money: { label: "Money in and out", hint: "Income and expenses of the week or month that ended." },
  commitments: { label: "Upcoming commitments", hint: "The recurring expenses planned for the week or month that starts." },
  goals: { label: "Goal progress", hint: "What you saved, and which goals are still open." },
} as const;
