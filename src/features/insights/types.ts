/** Integer centavos. */
export type PeriodTotals = {
  income: number;
  expenses: number;
  contributions: number;
  withdrawals: number;
  contribution_count: number;
};

export type CashFlowPoint = { starts_on: string; income: number; expenses: number };

export type RecentItem = {
  id: string;
  kind: "income" | "expense" | "deposit" | "withdrawal";
  title: string;
  /** The category. Null for savings. */
  detail: string | null;
  icon: string;
  goal_id: string | null;
  amount: number;
  day: string;
};

export type Overview = {
  current: PeriodTotals;
  previous: PeriodTotals;
  series: CashFlowPoint[];
  goals: { active: number; completed: number };
  budgets: { count: number; amount: number; spent: number };
  recent: RecentItem[];
};

/** What a category added up to, and in the period before. */
export type CategoryTotal = {
  id: string;
  name: string;
  icon: string;
  type: "income" | "expense";
  amount: number;
  previous: number;
  count: number;
};

type FlowTotals = { income: number; expenses: number; count: number };

export type Spending = {
  current: FlowTotals;
  previous: FlowTotals;
  /** Twelve calendar months ending with the period's last day. */
  months: CashFlowPoint[];
  categories: CategoryTotal[];
  days: { count: number; top: { day: string; amount: number } | null };
  recurring: { title: string; category: string; icon: string; months: number; monthly: number; last_on: string }[];
};

export type GoalInsight = {
  id: string;
  name: string;
  status: "active" | "completed" | "archived";
  target_amount: number;
  target_date: string | null;
  balance: number;
  remaining: number;
  progress: number;
  /** Added in the period, and in the one before. */
  contributions: number;
  previous: number;
  /** Added less taken out over the last 90 days up to today. */
  recent_net: number;
  first_on: string | null;
};

type SavingsTotals = Pick<PeriodTotals, "contributions" | "withdrawals" | "contribution_count">;

export type Savings = {
  current: SavingsTotals;
  previous: SavingsTotals;
  months: { starts_on: string; contributions: number; withdrawals: number; balance: number }[];
  goals: GoalInsight[];
  recent: RecentItem[];
};

export type BudgetInPeriod = {
  id: string;
  name: string;
  category_id: string;
  category_name: string;
  category_icon: string;
  amount: number;
  spent: number;
  starts_on: string;
  ends_on: string;
};

export type Budgets = {
  budgets: BudgetInPeriod[];
  months: { starts_on: string; amount: number; spent: number }[];
};

type SharedTotals = { income: number; expenses: number; contributions: number; withdrawals: number };

/** Amounts are in hundredths of the space's own currency. */
export type SharedInsights = {
  current: SharedTotals;
  previous: SharedTotals;
  months: ({ starts_on: string } & SharedTotals)[];
  categories: CategoryTotal[];
  /** Deposits into goals. No id once their account is deleted. */
  members: { id: string | null; amount: number }[];
  goals: Pick<GoalInsight, "id" | "name" | "status" | "target_amount" | "balance" | "remaining" | "progress">[];
  budgets: BudgetInPeriod[];
  debts: { open: number; i_owe: number; owed_to_me: number };
};
