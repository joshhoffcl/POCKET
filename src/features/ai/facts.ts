import { formatDate, formatDateRange } from "../../lib/dates.ts";
import { type Currency, describeChange, formatMoney, percentChange, percentOf } from "../../lib/money.ts";
import { type BudgetUse, budgetUseLabels } from "../insights/budgets.ts";
import { budgetStatus } from "../budgets/status.ts";
import { spendingFindings } from "../insights/findings.ts";
import { type Frequency, neededBy, reachAtPace, reachTarget, recentPace } from "../insights/forecast.ts";
import { goalCompletion } from "../insights/goals.ts";
import { daysBetween, type Period } from "../insights/period.ts";
import type { BudgetInPeriod, CategoryTotal, Overview, Savings, SharedInsights, Spending } from "../insights/types.ts";
import type { MoneyPosition, PocketOption } from "../pockets/types.ts";

/**
 * Figures an AI model may talk about. POCKET works all of them out and writes them as text, so the model has
 * nothing to add up, and every amount in its answer can be looked up here again.
 */
export type Facts = {
  title: string;
  /** The days, or the moment, the figures are for. */
  period: string;
  /** The page that shows the same figures. */
  href: string;
  rows: [label: string, value: string][];
  notes: string[];
};

/** More than anyone reads in an answer, and a limit on what is sent. */
const MAX_ROWS = 15;

const periodQuery = ({ from, to }: Period) => `?period=custom&from=${from}&to=${to}`;
const inPeriod = ({ from, to }: Period) => formatDateRange(from, to);
const before = ({ previousFrom, previousTo }: Period) => formatDateRange(previousFrom, previousTo);

function compare(current: number, previous: number, currency?: Currency) {
  const percent = percentChange(current, previous);
  return describeChange(current, previous, currency) + (percent === null ? "" : ` (${Math.abs(percent)}%)`);
}

export function incomeAndExpenses({ current, previous }: Overview, period: Period): Facts {
  const net = current.income - current.expenses;
  return {
    title: "Income and expenses",
    period: inPeriod(period),
    href: `/insights${periodQuery(period)}`,
    rows: [
      ["Income", formatMoney(current.income, "PHP")],
      ["Expenses", formatMoney(current.expenses, "PHP")],
      ["Net cash flow (income minus expenses)", formatMoney(net, "PHP")],
      ...(current.income > 0
        ? [["Net cash flow as a share of income", `${percentOf(net, current.income)}%`] as [string, string]]
        : []),
      ["Added to savings goals", formatMoney(current.contributions, "PHP")],
      ["Taken out of savings goals", formatMoney(current.withdrawals, "PHP")],
      ["Net added to savings goals", formatMoney(current.contributions - current.withdrawals, "PHP")],
      [`Income in ${before(period)}`, formatMoney(previous.income, "PHP")],
      [`Expenses in ${before(period)}`, formatMoney(previous.expenses, "PHP")],
      [`Income compared with ${before(period)}`, compare(current.income, previous.income)],
      [`Expenses compared with ${before(period)}`, compare(current.expenses, previous.expenses)],
    ],
    notes: ["Money moved into savings goals is not an expense.", "Net cash flow is what wasn’t spent. It is not a bank balance."],
  };
}

const expenseRows = (categories: CategoryTotal[], period: Period, total: number, currency: Currency) =>
  categories
    .filter(({ type, amount, previous }) => type === "expense" && amount + previous > 0)
    .slice(0, MAX_ROWS)
    .map(({ name, amount, previous, count }): [string, string] => [
      name,
      `${formatMoney(amount, currency)}, ${percentOf(amount, total)}% of expenses, ${count} ${count === 1 ? "transaction" : "transactions"}. ` +
        `${formatMoney(previous, currency)} in ${before(period)}. Change: ${compare(amount, previous, currency)}`,
    ]);

export function spendingByCategory(spending: Spending, period: Period): Facts {
  const findings = spendingFindings(spending, { to: period.to, compared: before(period) });
  return {
    title: "Spending by category",
    period: inPeriod(period),
    href: `/insights/spending${periodQuery(period)}`,
    rows: [
      ["All expenses", formatMoney(spending.current.expenses, "PHP")],
      ...expenseRows(spending.categories, period, spending.current.expenses, "PHP"),
      ...spending.recurring
        .slice(0, 5)
        .map(({ title, category, months, monthly }): [string, string] => [
          `Paid again and again: ${title}`,
          `${category}, about ${formatMoney(monthly, "PHP")} a month, seen in ${months} months`,
        ]),
    ],
    notes: findings.map(({ title, detail }) => `${title}. ${detail}`),
  };
}

export function savingsAndGoals({ current, previous, goals }: Savings, period: Period): Facts {
  const { held, targets } = goalCompletion(goals.filter(({ status }) => status !== "archived"));
  return {
    title: "Savings and goals",
    period: inPeriod(period),
    href: `/insights/savings${periodQuery(period)}`,
    rows: [
      ["Added to savings goals", formatMoney(current.contributions, "PHP")],
      ["Taken out of savings goals", formatMoney(current.withdrawals, "PHP")],
      ["Net added", formatMoney(current.contributions - current.withdrawals, "PHP")],
      ["Number of contributions", String(current.contribution_count)],
      [`Added in ${before(period)}`, formatMoney(previous.contributions, "PHP")],
      ["All goals together, today", `${formatMoney(held, "PHP")} of ${formatMoney(targets, "PHP")}, ${percentOf(held, targets)}%`],
      ...goals
        .filter(({ status }) => status !== "archived")
        .slice(0, MAX_ROWS)
        .map((goal): [string, string] => [
          `Goal: ${goal.name}`,
          `${goal.status === "completed" ? "Completed. " : ""}${goalProgress(goal, "PHP")}. ` +
            `${formatMoney(goal.contributions, "PHP")} added in this period. ` +
            (goal.target_date ? `Deadline ${formatDate(goal.target_date)}` : "No deadline"),
        ]),
    ],
    notes: ["Goal balances are as they are today. They are what was recorded, not a bank balance."],
  };
}

const goalProgress = (
  { balance, target_amount, remaining }: Pick<Savings["goals"][number], "balance" | "target_amount" | "remaining">,
  currency: Currency,
) =>
  `${formatMoney(balance, currency)} of ${formatMoney(target_amount, currency)} saved, ` +
  `${percentOf(balance, target_amount)}%, ${formatMoney(remaining, currency)} left`;

/** What it takes to reach goals in time, from today's balances. `by` replaces the goal's own deadline. */
export function goalPlan(
  goals: Savings["goals"],
  { amount, every = "month", by }: { amount?: number; every?: Frequency; by?: string },
  today: string,
): Facts {
  const rows = goals.slice(0, 5).flatMap((goal): [string, string][] => {
    const deadline = by ?? goal.target_date;
    const isAhead = deadline !== null && deadline > today;
    const needed = (frequency: Frequency) => {
      const each = isAhead ? neededBy(goal.remaining, deadline, frequency, today) : null;
      return each === null ? `too close for every ${frequency}` : `${formatMoney(each, "PHP")} every ${frequency}`;
    };
    const pace = recentPace({ net: goal.recent_net, firstOn: goal.first_on, today });
    const atPace = pace && reachAtPace(goal.remaining, pace.perDay, today);
    const reached = amount ? reachTarget(goal.remaining, amount, every, today) : null;
    return [
      [`${goal.name}: today`, goalProgress(goal, "PHP")],
      [
        `${goal.name}: ${by ? "date asked about" : "deadline"}`,
        deadline === null
          ? "none set"
          : isAhead
            ? `${formatDate(deadline)}, ${daysBetween(today, deadline)} days left`
            : `${formatDate(deadline)}, already passed`,
      ],
      ...(isAhead
        ? [[`${goal.name}: needed for ${formatDate(deadline)}`, (["day", "week", "month"] as const).map(needed).join(", or ")] as [string, string]]
        : []),
      [
        `${goal.name}: at the recent pace`,
        pace
          ? `about ${formatMoney(pace.perMonth, "PHP")} a month over the last ${pace.days} days, so reached ` +
            (atPace ? `around ${formatDate(atPace)}` : "in more than 50 years") +
            (isAhead ? (atPace && atPace <= deadline ? ", in time" : ", too late for the date") : "")
          : "nothing to go by: no money was added over the last 90 days, or more was taken out",
      ],
      ...(amount
        ? [
            [
              `${goal.name}: adding ${formatMoney(amount, "PHP")} every ${every}`,
              reached
                ? `${reached.count} times, reached around ${formatDate(reached.day)}` +
                  (isAhead ? (reached.day <= deadline ? ", in time" : ", too late for the date") : "")
                : "takes more than 50 years",
            ] as [string, string],
          ]
        : []),
    ];
  });
  return {
    title: "Goal estimates",
    period: `As of ${formatDate(today)}`,
    href: "/insights/savings",
    rows,
    notes: [
      "These are estimates, not a promise. They assume every contribution is made on time and nothing is taken out.",
      "Whether these amounts are affordable depends on bills and plans that POCKET may not know about.",
    ],
  };
}

function budgetRows(budgets: BudgetInPeriod[], currency: Currency) {
  return [...budgets]
    .sort((a, b) => b.spent / b.amount - a.spent / a.amount)
    .slice(0, MAX_ROWS)
    .map(({ name, category_name, amount, spent, starts_on, ends_on }): [string, string] => {
      const use: BudgetUse = spent === 0 ? "unused" : budgetStatus({ spent, limit: amount });
      const left = amount - spent;
      return [
        `${name} (${category_name}, ${formatDateRange(starts_on, ends_on)})`,
        `${formatMoney(spent, currency)} of ${formatMoney(amount, currency)} spent, ${percentOf(spent, amount)}%, ` +
          `${formatMoney(Math.abs(left), currency)} ${left < 0 ? "over" : "left"}. ${budgetUseLabels[use]}`,
      ];
    });
}

export function budgetFigures(budgets: BudgetInPeriod[], period: Period): Facts {
  return {
    title: "Budgets",
    period: inPeriod(period),
    href: `/insights/budgets${periodQuery(period)}`,
    rows: budgetRows(budgets, "PHP"),
    notes: budgets.length ? ["The most used budgets come first."] : ["There are no budgets on these days."],
  };
}

export function pocketFigures(position: MoneyPosition, pockets: PocketOption[], today: string): Facts {
  const active = pockets.filter(({ archived_at }) => archived_at === null);
  return {
    title: "Pockets",
    period: `As of ${formatDate(today)}`,
    href: "/pockets",
    rows: [
      ["In pockets", formatMoney(position.in_pockets, "PHP")],
      ["In savings goals", formatMoney(position.in_goals, "PHP")],
      ["Not set aside for anything", formatMoney(position.unassigned, "PHP")],
      ...active
        .slice(0, MAX_ROWS)
        .map(({ name, balance }): [string, string] => [`Pocket: ${name}`, formatMoney(balance, "PHP")]),
    ],
    notes: ["These add up what was recorded in POCKET since the start. They are not verified bank balances."],
  };
}

const kinds = { income: "Income", expense: "Expense", deposit: "Added to a goal", withdrawal: "Taken out of a goal" };

export function recentActivity({ recent }: Overview, period: Period): Facts {
  return {
    title: "Recent activity",
    period: inPeriod(period),
    href: "/transactions",
    rows: recent.map(({ day, kind, detail, title, amount }) => [
      `${formatDate(day)}, ${kinds[kind]}${detail ? `, ${detail}` : ""}`,
      `${title}, ${formatMoney(amount, "PHP")}`,
    ]),
    notes: [recent.length ? "The latest entries only, not all of them." : "Nothing was recorded on these days."],
  };
}

type Space = { id: string; currency: Currency };

/** Group figures only. Who paid or added what stays out: the assistant doesn't need other people's names. */
export function spaceTotals({ current, previous, debts }: SharedInsights, period: Period, { id, currency }: Space): Facts {
  const money = (amount: number) => formatMoney(amount, currency);
  return {
    title: "Shared income and expenses",
    period: inPeriod(period),
    href: `/spaces/${id}/insights${periodQuery(period)}`,
    rows: [
      ["Shared income", money(current.income)],
      ["Shared expenses", money(current.expenses)],
      ["Added to shared goals", money(current.contributions)],
      ["Taken out of shared goals", money(current.withdrawals)],
      [`Shared expenses in ${before(period)}`, money(previous.expenses)],
      [`Shared expenses compared with ${before(period)}`, compare(current.expenses, previous.expenses, currency)],
      ["Still to settle between members, today", money(debts.open)],
      ["Of that, the person asking owes", money(debts.i_owe)],
      ["Of that, the person asking is owed", money(debts.owed_to_me)],
    ],
    notes: ["A split expense counts once, at its full amount."],
  };
}

export function spaceSpending({ current, categories }: SharedInsights, period: Period, { id, currency }: Space): Facts {
  return {
    title: "Shared spending by category",
    period: inPeriod(period),
    href: `/spaces/${id}/insights${periodQuery(period)}`,
    rows: [
      ["All shared expenses", formatMoney(current.expenses, currency)],
      ...expenseRows(categories, period, current.expenses, currency),
    ],
    notes: [],
  };
}

export function spaceGoals(
  { current, goals, members }: SharedInsights,
  period: Period,
  { id, currency }: Space,
  userId: string,
): Facts {
  const active = goals.filter(({ status }) => status !== "archived");
  const { held, targets } = goalCompletion(active);
  return {
    title: "Shared goals",
    period: inPeriod(period),
    href: `/spaces/${id}/insights${periodQuery(period)}`,
    rows: [
      ["Added by the whole group", formatMoney(current.contributions, currency)],
      ["Of that, added by the person asking", formatMoney(members.find((member) => member.id === userId)?.amount ?? 0, currency)],
      ["Taken out by the group", formatMoney(current.withdrawals, currency)],
      [
        "All shared goals together, today",
        `${formatMoney(held, currency)} of ${formatMoney(targets, currency)}, ${percentOf(held, targets)}%`,
      ],
      ...active
        .slice(0, MAX_ROWS)
        .map((goal): [string, string] => [
          `Goal: ${goal.name}`,
          `${goal.status === "completed" ? "Completed. " : ""}${goalProgress(goal, currency)}`,
        ]),
    ],
    notes: ["Goal balances are as they are today, from the first contribution on. Amounts added are for the period."],
  };
}

export function spaceBudgets({ budgets }: SharedInsights, period: Period, { id, currency }: Space): Facts {
  return {
    title: "Shared budgets",
    period: inPeriod(period),
    href: `/spaces/${id}/insights${periodQuery(period)}`,
    rows: budgetRows(budgets, currency),
    notes: budgets.length ? ["The most used budgets come first."] : ["This space has no budgets on these days."],
  };
}
