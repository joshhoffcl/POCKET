/**
 * What each figure means, in the words people read. The pages, the PDF reports and the README all follow this
 * list, and the database functions `insights_*` follow the same rules.
 */
export const metrics = {
  income: {
    label: "Income",
    definition:
      "All income dated inside the period. Voided records don’t count. A refund is recorded as income, so it raises income instead of lowering expenses.",
  },
  expenses: {
    label: "Expenses",
    definition:
      "All expenses dated inside the period. Voided records don’t count. Money moved into a goal or between pockets isn’t spending, so it isn’t here.",
  },
  netCashFlow: {
    label: "Net cash flow",
    definition: "Income minus expenses. Below zero means more was spent than came in.",
  },
  savingsRate: {
    label: "Savings rate",
    definition:
      "Net cash flow as a share of income. It shows what wasn’t spent, whether or not it went into a goal. It can’t be worked out without income, and one unusual month can swing it a lot.",
  },
  perDay: {
    label: "Spent per day",
    definition: "Expenses divided by every day of the period, days without spending included.",
  },
  categoryTotal: {
    label: "Total",
    definition: "Everything in this category dated inside the period. Voided records don’t count.",
  },
  records: {
    label: "Transactions",
    definition: "How many transactions the total is made of.",
  },
  perRecord: {
    label: "Average",
    definition: "The total divided by the number of transactions.",
  },
  perMonth: {
    label: "Per month",
    definition:
      "The total of the last 12 calendar months divided by the months that have any. The current month counts as it stands today.",
  },
  contributions: {
    label: "Added to goals",
    definition:
      "Deposits into savings goals dated inside the period. Entries that were reversed or corrected don’t count, and neither do their reversals. This is money you moved, not income.",
  },
  withdrawals: {
    label: "Taken out of goals",
    definition:
      "Withdrawals from savings goals dated inside the period. Reversing a deposit isn’t a withdrawal. This is money you moved, not spending.",
  },
  netSavings: {
    label: "Net added",
    definition: "What was added to goals less what was taken out, inside the period.",
  },
  averageContribution: {
    label: "Average contribution",
    definition: "The amount added to goals divided by the number of deposits.",
  },
  totalSaved: {
    label: "Held in goals",
    definition:
      "What your goals held together on the last day of the period. Archived goals count here too, so it can be more than the dashboard shows.",
  },
  goalCompletion: {
    label: "Goal completion",
    definition:
      "What your goals hold today as a share of their targets together, without archived goals. Money above a target doesn’t make up for another goal, so it never passes 100%.",
  },
  activeGoals: {
    label: "Active goals",
    definition: "Goals that haven’t reached their target and aren’t archived, as they are today.",
  },
  completedGoals: {
    label: "Completed goals",
    definition: "Goals holding at least their target amount that aren’t archived, as they are today.",
  },
  budgeted: {
    label: "Budgeted",
    definition: "The limits of every budget that shares at least a day with the period, except archived ones.",
  },
  budgetSpent: {
    label: "Spent",
    definition:
      "Expenses in each budget’s category on the budget’s own days, also when the period covers only some of them. Voided records don’t count.",
  },
  budgetLeft: {
    label: "Left",
    definition: "The limits minus the spending. Below zero means more was spent than all the budgets together.",
  },
  budgetUse: {
    label: "Budget used",
    definition:
      "Spending in each budget’s category on the budget’s own days, divided by the limits. It counts every budget that shares at least a day with the period, except archived ones.",
  },
  sharedIncome: {
    label: "Shared income",
    definition: "All shared income dated inside the period. Voided records don’t count.",
  },
  sharedExpenses: {
    label: "Shared expenses",
    definition:
      "All shared expenses dated inside the period. An expense counts once, at its full amount, however it is split. Paying someone back isn’t spending, and voided records don’t count.",
  },
  sharedContributions: {
    label: "Added to shared goals",
    definition:
      "Deposits into this space’s goals dated inside the period. Entries that were reversed or corrected don’t count, and neither do their reversals.",
  },
  sharedWithdrawals: {
    label: "Taken out",
    definition: "Withdrawals from this space’s goals dated inside the period. Reversing a deposit isn’t a withdrawal.",
  },
  sharedHeld: {
    label: "Held in shared goals",
    definition: "What this space’s goals hold together today, without archived goals.",
  },
  openShares: {
    label: "Still to settle",
    definition:
      "Shares of split expenses that members haven’t paid back yet, as it is today. POCKET only records this. It doesn’t move money.",
  },
} as const satisfies Record<string, { label: string; definition: string }>;

export type Metric = keyof typeof metrics;
