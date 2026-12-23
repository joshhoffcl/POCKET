import { addMonths, formatDate, formatDateRange, formatMonth, lastDayOfMonth, monthToDate } from "../../lib/dates.ts";
import { formatPeso, percentChange, percentOf } from "../../lib/money.ts";
import { budgetStatus } from "../budgets/status.ts";
import { budgetsByCategory } from "../insights/budgets.ts";
import { neededBy, reachAtPace, recentPace } from "../insights/forecast.ts";
import { daysBetween } from "../insights/period.ts";
import type { BudgetInPeriod, GoalInsight, Savings, Spending } from "../insights/types.ts";

export type Suggestion = {
  /** The same subject keeps the same key, so a dismissed suggestion stays away until its subject changes. */
  key: string;
  title: string;
  explanation: string;
  figures: [label: string, value: string][];
  /** The days the figures come from. */
  period: string;
  /** One thing the person could do, in POCKET or outside it. Nothing is ever done for them. */
  step: { text: string; label: string; href: string };
  assumptions: string[];
  /** For a bar, in whole percent. */
  progress?: { value: number; label: string; tone?: "warning" | "destructive" };
};

export type SuggestionData = {
  today: string;
  /** Up to today. Its months include this one. */
  savings: Savings;
  /** Goals for emergencies, by id. */
  emergencyGoals: Set<string>;
  /** This month so far, against the same days of last month. */
  thisMonth: Spending;
  /** The three months before this one, and their budgets. */
  finished: Spending;
  finishedBudgets: BudgetInPeriod[];
  currentBudgets: BudgetInPeriod[];
};

/** Months of expenses an emergency fund is often measured against. A rule of thumb, not advice. */
const EMERGENCY_MONTHS = 3;
/** Spending people can usually change from one month to the next. Rent, health or school isn't. */
const FLEXIBLE = new Set(["Dining", "Shopping", "Entertainment", "Travel", "Other expense"]);

const RECORDS = "This uses only what you recorded in POCKET. Anything you didn’t record is missing from it.";
const NOT_A_BANK = "Balances are what you recorded, not verified bank balances.";
const ESTIMATE = "This is an estimate, not a promise. It assumes every contribution is made on time and nothing is taken out.";

/**
 * Worked out by fixed rules from someone's own records, the most pressing first. `missing` says what the
 * records are too few for. The same records always give the same suggestions.
 */
export function buildSuggestions(data: SuggestionData): { suggestions: Suggestion[]; missing: string[] } {
  const usual = usualMonth(data);
  const missing: string[] = [];
  if (!usual) {
    missing.push(
      "What you usually spend and have left over in a month. That needs at least one finished month with records.",
    );
  } else if (usual.income === 0) {
    missing.push("Whether your goals fit your income. No income is recorded in the months POCKET looked at.");
  }
  const active = data.savings.goals.filter(({ status }) => status === "active");
  if (active.length === 0) missing.push("What to set aside each month. That needs a savings goal with a deadline.");
  const undated = active.filter(({ target_date }) => target_date === null);
  if (undated.length > 0) {
    missing.push(
      `How much ${undated.map(({ name }) => `“${name}”`).join(", ")} ${undated.length === 1 ? "needs" : "need"} each month. That takes a deadline.`,
    );
  }
  return {
    suggestions: [
      ...currentBudgets(data),
      ...active.filter(({ target_date }) => target_date !== null).map((goal) => goalPlan(goal, usual, data.today)),
      ...goalsTogether(active, usual, data.today),
      ...emergency(data, usual),
      ...higherSpending(data),
      ...budgetFit(data, usual),
      ...consistency(data),
    ],
    missing,
  };
}

type Usual = { months: number; period: string; income: number; expenses: number; left: number };

/** Averages of the finished months, counted from the first one with a record. */
function usualMonth({ today, finished }: SuggestionData): Usual | null {
  const thisMonth = today.slice(0, 7);
  const last = finished.months.filter(({ starts_on }) => {
    const month = starts_on.slice(0, 7);
    return month < thisMonth && month >= addMonths(thisMonth, -3);
  });
  const first = last.findIndex(({ income, expenses }) => income > 0 || expenses > 0);
  if (first === -1) return null;
  const used = last.slice(first);
  const average = (key: "income" | "expenses") => Math.round(used.reduce((sum, month) => sum + month[key], 0) / used.length);
  const [income, expenses] = [average("income"), average("expenses")];
  return {
    months: used.length,
    period: formatDateRange(used[0].starts_on, lastDayOfMonth(used.at(-1)!.starts_on.slice(0, 7))),
    income,
    expenses,
    left: income - expenses,
  };
}

function goalPlan(goal: GoalInsight, usual: Usual | null, today: string): Suggestion {
  const { id, name, remaining, balance, target_amount } = goal;
  const deadline = goal.target_date!;
  const pace = recentPace({ net: goal.recent_net, firstOn: goal.first_on, today });
  const atPace = pace && reachAtPace(remaining, pace.perDay, today);
  const base = {
    key: `goal:${id}`,
    period: `As of ${formatDate(today)}`,
    progress: { value: percentOf(balance, target_amount), label: `${percentOf(balance, target_amount)}% of “${name}” saved` },
  };
  const paceFigure: [string, string] = [
    "Your recent pace",
    pace ? `${formatPeso(pace.perMonth)} a month` : "Nothing added over the last 90 days",
  ];
  const left: [string, string] = ["Still needed", `${formatPeso(remaining)} of ${formatPeso(target_amount)}`];
  const step = { label: "Open the goal", href: `/goals/${id}` };
  if (deadline <= today) {
    return {
      ...base,
      title: `“${name}” is past its deadline`,
      explanation: `The deadline was ${formatDate(deadline)}, and the goal still needs ${formatPeso(remaining)}.${
        atPace ? ` At your recent pace it would be reached around ${formatDate(atPace)}.` : ""
      }`,
      figures: [left, paceFigure],
      step: { ...step, text: "Choose a new deadline, or lower the target." },
      assumptions: [ESTIMATE, NOT_A_BANK],
    };
  }
  const days = daysBetween(today, deadline);
  const [perMonth, perWeek, perDay] = (["month", "week", "day"] as const).map((every) => neededBy(remaining, deadline, every, today));
  // The longest step that still fits before the deadline.
  const [amount, every] = perMonth ? [perMonth, "month"] : perWeek ? [perWeek, "week"] : [perDay!, "day"];
  const isOnTrack = atPace !== null && atPace <= deadline;
  // What a month would take, also when less than a month is left.
  const monthly = perMonth ?? remaining;
  const isBeyondUsual = usual !== null && usual.income > 0 && monthly > usual.left;
  return {
    ...base,
    title: isOnTrack
      ? `“${name}” is on track for ${formatDate(deadline)}`
      : isBeyondUsual
        ? `${formatDate(deadline)} looks hard to reach for “${name}”`
        : `Add ${formatPeso(amount)} a ${every} to reach “${name}” in time`,
    explanation: isOnTrack
      ? `At your recent pace it would be reached around ${formatDate(atPace)}, before its deadline.`
      : [
          `It needs ${formatPeso(remaining)} more in ${days} ${days === 1 ? "day" : "days"}.`,
          isBeyondUsual
            ? usual.left > 0
              ? `That is more than the ${formatPeso(usual.left)} a month you had left over on average.`
              : "On average you spent as much as you earned or more, so nothing was left over for it."
            : "",
          atPace
            ? `At your recent pace it would be reached around ${formatDate(atPace)}.`
            : "There is no recent pace to go by.",
        ]
          .filter(Boolean)
          .join(" "),
    figures: [
      left,
      ["Each month", perMonth ? formatPeso(perMonth) : "Less than a month left"],
      ["Each week", perWeek ? formatPeso(perWeek) : "Less than a week left"],
      ["Each day", formatPeso(perDay!)],
      paceFigure,
      ...(usual && usual.income > 0
        ? [["Left over in a usual month", `${formatPeso(usual.left)}, ${usual.period}`] as [string, string]]
        : []),
    ],
    step: {
      ...step,
      text: isOnTrack
        ? "Keep adding what you add now."
        : isBeyondUsual
          ? "A later deadline or a smaller target would lower the amount."
          : `Set aside ${formatPeso(amount)} a ${every}, if your bills and plans allow it.`,
    },
    assumptions: [
      ESTIMATE,
      ...(usual && usual.income > 0
        ? ["Left over means income minus expenses, before money you moved into goals. It isn’t all free to save: some of it may already have a purpose."]
        : []),
      NOT_A_BANK,
    ],
  };
}

function goalsTogether(active: GoalInsight[], usual: Usual | null, today: string): Suggestion[] {
  const needs = active.flatMap(({ remaining, target_date }) =>
    target_date && target_date > today ? [neededBy(remaining, target_date, "month", today) ?? remaining] : [],
  );
  const total = needs.reduce((sum, need) => sum + need, 0);
  if (!usual || usual.income === 0 || needs.length < 2 || total <= usual.left) return [];
  return [
    {
      key: "goals-together",
      title: "Your goals together need more than you usually have left over",
      explanation: `To reach all ${needs.length} deadlines you would set aside ${formatPeso(total)} a month. On average you had ${formatPeso(usual.left)} left over.`,
      figures: [
        ["All goals, each month", formatPeso(total)],
        ["Usual income", formatPeso(usual.income)],
        ["Usual expenses", formatPeso(usual.expenses)],
        ["Usually left over", formatPeso(usual.left)],
      ],
      period: usual.period,
      step: { text: "Choose which goal comes first, and give the others more time.", label: "Open your goals", href: "/goals" },
      assumptions: [ESTIMATE, RECORDS],
    },
  ];
}

/** Budgets that run now and are close to their limit or over it. */
function currentBudgets({ today, currentBudgets }: SuggestionData): Suggestion[] {
  return currentBudgets
    .filter(({ amount, spent, starts_on, ends_on }) => starts_on <= today && ends_on >= today && spent * 100 >= amount * 80)
    .sort((a, b) => b.spent / b.amount - a.spent / a.amount)
    .map(({ id, name, category_name, amount, spent, starts_on, ends_on }) => {
      const left = amount - spent;
      const days = daysBetween(today, ends_on) + 1;
      const inDays = days === 1 ? "today is its last day" : `${days} days to go, counting today`;
      const perDay = Math.floor(left / days);
      return {
        key: `budget:${id}`,
        title:
          left < 0
            ? `“${name}” is ${formatPeso(-left)} over its limit`
            : left === 0
              ? `“${name}” has reached its limit`
              : `“${name}” has ${formatPeso(left)} left`,
        explanation: `You spent ${formatPeso(spent)} of ${formatPeso(amount)} on ${category_name}, with ${inDays}.`,
        figures: [
          ["Spent", `${formatPeso(spent)}, ${percentOf(spent, amount)}% of the limit`],
          left < 0 ? ["Over the limit", formatPeso(-left)] : ["Left", formatPeso(left)],
          ...(perDay > 0 ? [["Left for each day", formatPeso(perDay)] as [string, string]] : []),
        ],
        period: formatDateRange(starts_on, ends_on),
        step: {
          text:
            perDay > 0
              ? `Staying under ${formatPeso(perDay)} a day keeps you within it.`
              : `See what in ${category_name} can wait until ${formatDate(ends_on)}, or raise the limit if it was set too low.`,
          label: "Open your budgets",
          href: "/budgets",
        },
        assumptions: [RECORDS, "Bills that are still to come aren’t counted."],
        progress: {
          value: percentOf(spent, amount),
          label: `${percentOf(spent, amount)}% of “${name}” spent`,
          tone: budgetStatus({ spent, limit: amount }) === "over" ? ("destructive" as const) : ("warning" as const),
        },
      };
    });
}

function emergency({ savings, emergencyGoals, today }: SuggestionData, usual: Usual | null): Suggestion[] {
  if (!usual || usual.expenses === 0) return [];
  const goals = savings.goals.filter(({ id, status }) => emergencyGoals.has(id) && status !== "archived");
  const held = goals.reduce((sum, { balance }) => sum + balance, 0);
  const wanted = usual.expenses * EMERGENCY_MONTHS;
  const covered = Math.floor((held * 10) / usual.expenses) / 10;
  const figures: [string, string][] = [
    ["Emergency savings", formatPeso(held)],
    ["Usual expenses", `${formatPeso(usual.expenses)} a month`],
    [`${EMERGENCY_MONTHS} months of expenses`, formatPeso(wanted)],
    ...(held < wanted ? [["Still to go", formatPeso(wanted - held)] as [string, string]] : []),
  ];
  const shared = {
    key: "emergency",
    figures,
    period: `Expenses of ${usual.period}. Savings as of ${formatDate(today)}`,
    assumptions: [
      `${EMERGENCY_MONTHS} months of expenses is a common rule of thumb. What suits you depends on your work, your family and your debts.`,
      RECORDS,
      NOT_A_BANK,
    ],
  };
  if (goals.length === 0) {
    return [
      {
        ...shared,
        title: "You have no goal for emergencies yet",
        explanation: `A fund for ${EMERGENCY_MONTHS} months of your usual expenses would be ${formatPeso(wanted)}.`,
        step: { text: "Start a goal in the Emergency category, with an amount that suits you.", label: "Open your goals", href: "/goals" },
      },
    ];
  }
  return [
    {
      ...shared,
      title:
        held >= wanted
          ? `Your emergency savings cover ${covered} months of expenses`
          : `Your emergency savings cover ${covered === 1 ? "1 month" : `${covered} months`} of expenses`,
      explanation:
        held >= wanted
          ? `You recorded ${formatPeso(held)} for emergencies, more than ${EMERGENCY_MONTHS} months of your usual expenses.`
          : `Another ${formatPeso(wanted - held)} would cover ${EMERGENCY_MONTHS} months.`,
      step: {
        text: held >= wanted ? "Check once in a while that it still fits your expenses." : "Add to it regularly, even in small amounts.",
        label: "Open the goal",
        href: `/goals/${goals[0].id}`,
      },
      progress: {
        value: Math.min(100, percentOf(held, wanted)),
        label: `${Math.min(100, percentOf(held, wanted))}% of ${EMERGENCY_MONTHS} months of expenses`,
      },
    },
  ];
}

/** Flexible categories that are clearly above the same days of last month. At most two. */
function higherSpending({ today, thisMonth }: SuggestionData): Suggestion[] {
  const month = today.slice(0, 7);
  const { previousFrom, previousTo } = monthToDate(month, today);
  return thisMonth.categories
    .filter(
      ({ name, type, amount, previous }) =>
        type === "expense" &&
        FLEXIBLE.has(name) &&
        previous > 0 &&
        (amount - previous) * 100 >= previous * 20 &&
        (amount - previous) * 20 >= thisMonth.current.expenses,
    )
    .sort((a, b) => b.amount - b.previous - (a.amount - a.previous))
    .slice(0, 2)
    .map(({ id, name, amount, previous }) => {
      const more = amount - previous;
      const percent = percentChange(amount, previous);
      return {
        key: `spending:${id}:${month}`,
        title: `${name} is ${formatPeso(more)} above last month`,
        explanation: `You spent ${formatPeso(amount)} so far, against ${formatPeso(previous)} on the same days of last month.`,
        figures: [
          ["This month so far", formatPeso(amount)],
          [`In ${formatDateRange(previousFrom, previousTo)}`, formatPeso(previous)],
          ["Difference", `${formatPeso(more)} more${percent === null ? "" : ` (${percent}%)`}`],
        ],
        period: formatDateRange(`${month}-01`, today),
        step: {
          text: `If some of it was a one-off, there is nothing to change. Otherwise, ${name} is a place to look for savings.`,
          label: `See ${name}`,
          href: `/transactions?type=expense&category=${id}&from=${month}-01&to=${today}`,
        },
        assumptions: [RECORDS, "POCKET doesn’t know why an amount went up."],
      };
    });
}

/** Limits that didn't fit the last finished months, and the largest flexible category without one. At most three. */
function budgetFit({ today, finished, finishedBudgets, currentBudgets }: SuggestionData, usual: Usual | null): Suggestion[] {
  const from = `${addMonths(today.slice(0, 7), -3)}-01`;
  const to = lastDayOfMonth(addMonths(today.slice(0, 7), -1));
  // Only budgets that ended in those months: one that still runs isn't finished.
  const past = budgetsByCategory(finishedBudgets.filter(({ starts_on, ends_on }) => starts_on >= from && ends_on <= to));
  const step = { label: "Open your budgets", href: "/budgets" };
  const period = formatDateRange(from, to);
  const misfits = past
    .filter(({ count, overCount, spent, amount }) => count >= 2 && (overCount >= 2 || spent * 2 <= amount))
    .map(({ id, name, amount, spent, count, overCount }): Suggestion => {
      const [limit, average] = [Math.round(amount / count), Math.round(spent / count)];
      const isTooLow = overCount >= 2;
      return {
        key: `budget-fit:${id}:${to.slice(0, 7)}`,
        title: isTooLow ? `Your ${name} budget is often too low` : `Your ${name} budget has room to spare`,
        explanation: isTooLow
          ? `You went over it in ${overCount} of ${count} budgets.`
          : `You used ${percentOf(spent, amount)}% of ${count} budgets together.`,
        figures: [
          ["Limit, on average", formatPeso(limit)],
          ["Spent, on average", formatPeso(average)],
          ["Budgets over their limit", `${overCount} of ${count}`],
        ],
        period,
        step: {
          ...step,
          text: isTooLow
            ? `Either plan for about ${formatPeso(average)}, or decide what to cut. A limit that always breaks says little.`
            : `A limit closer to ${formatPeso(average)} would show sooner when something changes.`,
        },
        assumptions: [RECORDS, "Past months say what happened, not what the next one will bring."],
      };
    });
  const budgeted = new Set([...finishedBudgets, ...currentBudgets].map(({ category_id }) => category_id));
  const largest = finished.categories
    .filter(({ id, name, type, amount }) => type === "expense" && FLEXIBLE.has(name) && amount > 0 && !budgeted.has(id))
    .sort((a, b) => b.amount - a.amount)
    .at(0);
  const unbudgeted: Suggestion[] =
    usual && largest && largest.amount * 20 >= finished.current.expenses
      ? [
          {
            key: `no-budget:${largest.id}`,
            title: `${largest.name} has no budget`,
            explanation: `You spent ${formatPeso(Math.round(largest.amount / usual.months))} a month on it on average, ${percentOf(largest.amount, finished.current.expenses)}% of your expenses.`,
            figures: [
              ["On average each month", formatPeso(Math.round(largest.amount / usual.months))],
              ["Altogether", formatPeso(largest.amount)],
            ],
            period: usual.period,
            step: { ...step, text: `A budget for ${largest.name} tells you when it goes above what you meant to spend.` },
            assumptions: [RECORDS],
          },
        ]
      : [];
  return [...misfits, ...unbudgeted].slice(0, 3);
}

/** In how many of the last finished months something was added to goals. Needs three months since the first time. */
function consistency({ today, savings }: SuggestionData): Suggestion[] {
  const months = savings.months.filter(({ starts_on }) => starts_on.slice(0, 7) < today.slice(0, 7)).slice(-6);
  const first = months.findIndex(({ contributions }) => contributions > 0);
  const since = first === -1 ? [] : months.slice(first);
  if (since.length < 3) return [];
  const added = since.filter(({ contributions }) => contributions > 0);
  const average = Math.round(since.reduce((sum, { contributions }) => sum + contributions, 0) / since.length);
  const isEvery = added.length === since.length;
  return [
    {
      key: `consistency:${today.slice(0, 7)}`,
      title: isEvery
        ? `You added to your goals ${since.length} months in a row`
        : `You added to your goals in ${added.length} of ${since.length} months`,
      explanation: isEvery
        ? `On average you added ${formatPeso(average)} a month.`
        : `Nothing was added in ${since
            .filter(({ contributions }) => contributions === 0)
            .map(({ starts_on }) => formatMonth(starts_on))
            .join(", ")}. On average you added ${formatPeso(average)} a month.`,
      figures: [
        ["Months with a contribution", `${added.length} of ${since.length}`],
        ["Added, on average", `${formatPeso(average)} a month`],
      ],
      period: formatDateRange(since[0].starts_on, lastDayOfMonth(since.at(-1)!.starts_on.slice(0, 7))),
      step: {
        text: isEvery ? "Keep going." : "A small fixed amount right after payday is easier to keep up than a large one now and then.",
        label: "Open your goals",
        href: "/goals",
      },
      assumptions: [RECORDS, "Money you took out again isn’t subtracted here."],
    },
  ];
}
