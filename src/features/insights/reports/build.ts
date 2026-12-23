import "server-only";
import { requireUser } from "@/features/auth/session";
import { getPeople, getSpace } from "@/features/spaces/data";
import { getCategories } from "@/features/transactions/data";
import { type PaymentMethod, paymentMethods } from "@/features/transactions/schemas";
import { formatDateRange } from "@/lib/dates";
import { percentOf } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { budgetsByCategory, budgetUseLabels } from "../budgets";
import { getBudgetUse, getGoalChoices, getOverview, getSavings, getSharedInsights, getSpending } from "../data";
import { type Metric, metrics as definitions } from "../definitions";
import { goalCompletion } from "../goals";
import { type Bucket, bucketLabel, type Period } from "../period";
import type { BudgetInPeriod, CategoryTotal, GoalInsight } from "../types";
import type { Cell, Kind, Report, Section } from "./model";
import { type ReportFilters, reportPeriod, reportTypes } from "./schemas";

type Body = Pick<Report, "metrics" | "sections"> & { subject: string; currency?: Report["currency"] };

/**
 * Everything one report says. Null when it asks for a category, goal or space that isn't the user's to see:
 * the caller can't tell that apart from one that doesn't exist.
 * Lists of single records stop at `rowLimit` and say how many there are.
 */
export async function buildReport(filters: ReportFilters, rowLimit: number): Promise<Report | null> {
  await requireUser();
  const period = reportPeriod(filters);
  const body = await buildBody(filters, period, rowLimit);
  return (
    body && {
      currency: "PHP",
      ...body,
      title: reportTypes[filters.type],
      period: { from: period.from, to: period.to },
      generatedAt: new Date().toISOString(),
    }
  );
}

function buildBody(filters: ReportFilters, period: Period, rowLimit: number): Promise<Body | null> {
  switch (filters.type) {
    case "income-expense":
      return incomeAndExpenses(period, filters.category, rowLimit);
    case "savings":
      return savingsProgress(period, filters.goal, rowLimit);
    case "budgets":
      return budgetPerformance(period, filters.category);
    case "shared":
      return filters.space ? sharedSpace(period, filters.space, rowLimit) : Promise.resolve(null);
    default:
      return personal(period, filters.type !== "monthly");
  }
}

async function personal(period: Period, hasTimeline: boolean): Promise<Body> {
  const [overview, { categories }, savings, { budgets }] = await Promise.all([
    getOverview(period),
    getSpending(period),
    getSavings(period),
    getBudgetUse(period),
  ]);
  const { income, expenses, contributions, withdrawals } = overview.current;
  const limit = sumOf(budgets, "amount");
  return {
    subject: "Personal",
    metrics: [
      ...flowMetrics(income, expenses),
      metric("contributions", contributions),
      metric("withdrawals", withdrawals),
      metric("totalSaved", savings.months[savings.months.length - 1].balance),
      metric("budgetUse", limit > 0 ? percentOf(sumOf(budgets, "spent"), limit) : null, "percent"),
    ],
    sections: [
      ...(hasTimeline ? [timeline("By month", overview.series, period.bucket)] : []),
      categoryTable("Expenses by category", categories, "expense", period),
      categoryTable("Income by source", categories, "income", period),
      goalTable(savings.goals),
      budgetTable("Budgets by category", budgets),
    ],
  };
}

async function incomeAndExpenses(period: Period, categoryId: string | undefined, rowLimit: number): Promise<Body | null> {
  const category = categoryId && (await getCategories()).find(({ id }) => id === categoryId);
  if (categoryId && !category) return null;
  const [spending, overview, transactions] = await Promise.all([
    getSpending(period, categoryId),
    categoryId ? null : getOverview(period),
    listTransactions(period, categoryId, rowLimit),
  ]);
  const { income, expenses, count } = spending.current;
  return {
    subject: category ? `Personal, ${category.name} only` : "Personal",
    metrics: category
      ? [
          metric("categoryTotal", category.type === "income" ? income : expenses),
          metric("records", count, "count"),
          metric("perRecord", count > 0 ? Math.round((income + expenses) / count) : null),
        ]
      : [...flowMetrics(income, expenses), metric("records", count, "count")],
    sections: [
      overview
        ? timeline(period.bucket === "year" ? "By year" : "By month", overview.series, period.bucket)
        : timeline(`12 months up to ${bucketLabel(period.to, "month")}`, spending.months, "month"),
      ...(category
        ? []
        : [
            categoryTable("Expenses by category", spending.categories, "expense", period),
            categoryTable("Income by source", spending.categories, "income", period),
          ]),
      transactions,
    ],
  };
}

async function savingsProgress(period: Period, goalId: string | undefined, rowLimit: number): Promise<Body | null> {
  const goal = goalId && (await getGoalChoices()).find(({ id }) => id === goalId);
  if (goalId && !goal) return null;
  const [{ current, months, goals }, entries] = await Promise.all([
    getSavings(period, goalId),
    listGoalEntries(period, goalId, rowLimit),
  ]);
  const { held, targets } = goalCompletion(goals.filter(({ status }) => status !== "archived"));
  const { contributions, withdrawals, contribution_count: count } = current;
  return {
    subject: goal ? `Personal, ${goal.name} only` : "Personal",
    metrics: [
      metric("contributions", contributions),
      metric("withdrawals", withdrawals),
      metric("netSavings", contributions - withdrawals),
      metric("averageContribution", count > 0 ? Math.round(contributions / count) : null),
      metric("totalSaved", months[months.length - 1].balance),
      metric("goalCompletion", targets > 0 ? percentOf(held, targets) : null, "percent"),
    ],
    sections: [
      goalTable(goals),
      {
        title: `12 months up to ${bucketLabel(period.to, "month")}`,
        isTimeline: true,
        columns: [text("Month"), money("Added"), money("Taken out"), money("Held at the end")],
        rows: months.map((month) => [
          bucketLabel(month.starts_on, "month"),
          month.contributions,
          month.withdrawals,
          month.balance,
        ]),
      },
      entries,
    ],
  };
}

async function budgetPerformance(period: Period, categoryId: string | undefined): Promise<Body | null> {
  const category =
    categoryId && (await getCategories()).find(({ id, type }) => id === categoryId && type === "expense");
  if (categoryId && !category) return null;
  const { budgets, months } = await getBudgetUse(period, categoryId);
  const [limit, spent] = [sumOf(budgets, "amount"), sumOf(budgets, "spent")];
  return {
    subject: category ? `Personal, ${category.name} only` : "Personal",
    metrics: [
      metric("budgeted", limit),
      metric("budgetSpent", spent),
      metric("budgetLeft", limit - spent),
      metric("budgetUse", limit > 0 ? percentOf(spent, limit) : null, "percent"),
    ],
    sections: [
      budgetTable("By category", budgets),
      {
        title: "Every budget",
        columns: [text("Budget"), text("Days"), money("Limit"), money("Spent"), money("Left"), percent("Used")],
        rows: budgets.map(({ name, starts_on, ends_on, amount, spent }) => [
          name,
          formatDateRange(starts_on, ends_on),
          amount,
          spent,
          amount - spent,
          percentOf(spent, amount),
        ]),
      },
      {
        title: `12 months up to ${bucketLabel(period.to, "month")}`,
        note: "A budget counts in the month it starts.",
        isTimeline: true,
        columns: [text("Month"), money("Budgeted"), money("Spent"), money("Left")],
        rows: months.map(({ starts_on, amount, spent }) => [
          bucketLabel(starts_on, "month"),
          amount,
          spent,
          amount - spent,
        ]),
      },
    ],
  };
}

async function sharedSpace(period: Period, spaceId: string, rowLimit: number): Promise<Body | null> {
  const space = await getSpace(spaceId);
  if (!space) return null;
  const [data, people] = await Promise.all([getSharedInsights(space.id, period), getPeople(space.id)]);
  if (!data) return null;
  const { current, months, categories, members, goals, budgets, debts } = data;
  // In a document that others may read, everyone goes by their name.
  const nameOf = (id: string | null) => people.get(id ?? "")?.full_name ?? "Former member";
  const order = [...people.keys(), ""];
  const { held, targets } = goalCompletion(goals);
  const limit = sumOf(budgets, "amount");
  return {
    subject: space.name,
    currency: space.currency,
    metrics: [
      metric("sharedIncome", current.income),
      metric("sharedExpenses", current.expenses),
      metric("sharedContributions", current.contributions),
      metric("sharedWithdrawals", current.withdrawals),
      metric("sharedHeld", sumOf(goals, "balance")),
      metric("goalCompletion", targets > 0 ? percentOf(held, targets) : null, "percent"),
      metric("budgetUse", limit > 0 ? percentOf(sumOf(budgets, "spent"), limit) : null, "percent"),
      metric("openShares", debts.open),
    ],
    sections: [
      timeline(`12 months up to ${bucketLabel(period.to, "month")}`, months, "month"),
      categoryTable("Expenses by category", categories, "expense", period),
      {
        title: "Added to goals by member",
        note: "Only deposits into shared goals, in the order people joined. It doesn’t measure what anyone does for the space.",
        columns: [text("Member"), money("Added")],
        rows: members
          .sort((a, b) => order.indexOf(a.id ?? "") - order.indexOf(b.id ?? ""))
          .map(({ id, amount }) => [nameOf(id), amount]),
      },
      {
        title: "Shared goals",
        columns: [text("Goal"), money("Target"), money("Held today"), percent("Complete")],
        rows: goals.map(({ name, target_amount, balance, progress }) => [name, target_amount, balance, progress]),
      },
      budgetTable("Budgets by category", budgets),
      await listSharedTransactions(period, space.id, nameOf, rowLimit),
    ],
  };
}

// ---------------------------------------------------------------- the parts

const text = (label: string) => ({ label, kind: "text" as const });
const money = (label: string) => ({ label, kind: "money" as const });
const percent = (label: string) => ({ label, kind: "percent" as const });
const day = { label: "Date", kind: "date" as const };

const metric = (name: Metric, value: number | null, kind: Kind = "money") => ({ ...definitions[name], value, kind });

const flowMetrics = (income: number, expenses: number) => [
  metric("income", income),
  metric("expenses", expenses),
  metric("netCashFlow", income - expenses),
  metric("savingsRate", income > 0 ? percentOf(income - expenses, income) : null, "percent"),
];

function sumOf<Key extends string>(rows: Record<Key, number>[], key: Key): number {
  return rows.reduce((sum, row) => sum + row[key], 0);
}

function timeline(title: string, points: { starts_on: string; income: number; expenses: number }[], bucket: Bucket): Section {
  return {
    title,
    isTimeline: true,
    columns: [text(bucket === "year" ? "Year" : "Month"), money("Income"), money("Expenses"), money("Net")],
    rows: points.map(({ starts_on, income, expenses }) => [
      bucketLabel(starts_on, bucket),
      income,
      expenses,
      income - expenses,
    ]),
  };
}

function categoryTable(
  title: string,
  categories: CategoryTotal[],
  type: CategoryTotal["type"],
  { previousFrom, previousTo }: Period,
): Section {
  const rows = categories.filter((category) => category.type === type && category.amount > 0);
  const total = sumOf(rows, "amount");
  return {
    title,
    note: `The period before is ${formatDateRange(previousFrom, previousTo)}.`,
    columns: [
      text(type === "income" ? "Source" : "Category"),
      { label: "Transactions", kind: "count" },
      money("Amount"),
      percent("Share"),
      money("Period before"),
    ],
    rows: rows.map(({ name, count, amount, previous }) => [
      name,
      count,
      amount,
      Math.round((amount * 1000) / total) / 10,
      previous,
    ]),
  };
}

function goalTable(goals: GoalInsight[]): Section {
  return {
    title: "Savings goals",
    columns: [text("Goal"), money("Target"), money("Held today"), percent("Complete"), money("Added in this period")],
    rows: goals
      .filter(({ status, contributions }) => status !== "archived" || contributions > 0)
      .map(({ name, status, target_amount, balance, progress, contributions }) => [
        status === "archived" ? `${name} (archived)` : name,
        target_amount,
        balance,
        progress,
        contributions,
      ]),
  };
}

function budgetTable(title: string, budgets: BudgetInPeriod[]): Section {
  return {
    title,
    columns: [text("Category"), money("Limit"), money("Spent"), money("Left"), percent("Used"), text("Status")],
    rows: budgetsByCategory(budgets).map(({ name, amount, spent, use }) => [
      name,
      amount,
      spent,
      amount - spent,
      percentOf(spent, amount),
      budgetUseLabels[use],
    ]),
  };
}

// ------------------------------------------------------- lists of records

type Page<Row> = PromiseLike<{ data: Row[] | null; count: number | null; error: { code: string } | null }>;

const PAGE = 1000;
const PAGES_AT_ONCE = 6;

/**
 * Reads up to `limit` rows. The API hands out at most 1,000 at a time, so long lists come in several pages,
 * and only the first one counts them.
 * shortcut: a record added while a long list is read can shift a page by one row. If that ever matters, read
 * the rows in one database function instead.
 */
async function readRows<Row>(
  limit: number,
  getPage: (first: number, last: number, count: "exact" | undefined) => Page<Row>,
) {
  const read = async (first: number, count?: "exact") => {
    const { data, count: total, error } = await getPage(first, Math.min(first + PAGE, limit) - 1, count);
    // PGRST103: the list got shorter in the meantime.
    if (error && error.code !== "PGRST103") throw new Error(`Could not load the records for this report (${error.code})`);
    return { rows: data ?? [], total: total ?? 0 };
  };
  const { rows, total } = await read(0, "exact");
  for (let first = PAGE; first < Math.min(total, limit); first += PAGE * PAGES_AT_ONCE) {
    const starts = Array.from({ length: PAGES_AT_ONCE }, (_, index) => first + index * PAGE);
    const pages = await Promise.all(starts.filter((start) => start < Math.min(total, limit)).map((start) => read(start)));
    for (const page of pages) rows.push(...page.rows);
  }
  return { rows, total };
}

const typeNames = { income: "Income", expense: "Expense" };

async function listTransactions({ from, to }: Period, category: string | undefined, limit: number): Promise<Section> {
  const supabase = await createClient();
  type Row = {
    occurred_on: string;
    type: "income" | "expense";
    title: string;
    amount: number;
    payment_method: PaymentMethod | null;
    category: { name: string };
  };
  const { rows, total } = await readRows<Row>(limit, (first, last, count) => {
    let query = supabase
      .from("financial_transactions")
      .select("occurred_on, type, title, amount, payment_method, category:transaction_categories(name)", { count })
      .is("voided_at", null)
      .gte("occurred_on", from)
      .lte("occurred_on", to);
    if (category) query = query.eq("category_id", category);
    return query
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(first, last)
      .overrideTypes<Row[], { merge: false }>();
  });
  return {
    title: "Transactions",
    note: "Expenses are below zero, so the amounts add up to the net cash flow.",
    columns: [day, text("Type"), text("Title"), text("Category"), text("Paid with"), money("Amount")],
    rows: rows.map(({ occurred_on, type, title, amount, payment_method, category }): Cell[] => [
      occurred_on,
      typeNames[type],
      title,
      category.name,
      payment_method ? paymentMethods[payment_method] : "",
      type === "income" ? amount : -amount,
    ]),
    rowCount: total,
  };
}

async function listGoalEntries({ from, to }: Period, goal: string | undefined, limit: number): Promise<Section> {
  const supabase = await createClient();
  type Row = { entry_date: string; goal_name: string; type: "deposit" | "withdrawal"; amount: number; note: string };
  const { rows, total } = await readRows<Row>(limit, (first, last, count) => {
    let query = supabase
      .from("savings_goal_history")
      .select("entry_date, goal_name, type, amount, note", { count })
      .eq("status", "recorded")
      .gte("entry_date", from)
      .lte("entry_date", to);
    if (goal) query = query.eq("goal_id", goal);
    return query
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(first, last)
      .overrideTypes<Row[], { merge: false }>();
  });
  return {
    title: "Contributions and withdrawals",
    columns: [day, text("Goal"), text("Type"), text("Note"), money("Amount")],
    rows: rows.map(({ entry_date, goal_name, type, amount, note }): Cell[] => [
      entry_date,
      goal_name,
      type === "deposit" ? "Added" : "Taken out",
      note,
      type === "deposit" ? amount : -amount,
    ]),
    rowCount: total,
  };
}

async function listSharedTransactions(
  { from, to }: Period,
  space: string,
  nameOf: (id: string | null) => string,
  limit: number,
): Promise<Section> {
  const supabase = await createClient();
  type Row = {
    occurred_on: string;
    type: "income" | "expense";
    title: string;
    amount: number;
    category_name: string;
    paid_by: string | null;
  };
  const { rows, total } = await readRows<Row>(limit, (first, last, count) =>
    supabase
      .from("shared_transaction_summaries")
      .select("occurred_on, type, title, amount, category_name, paid_by", { count })
      .eq("space_id", space)
      .is("voided_at", null)
      .gte("occurred_on", from)
      .lte("occurred_on", to)
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(first, last)
      .overrideTypes<Row[], { merge: false }>(),
  );
  return {
    title: "Shared transactions",
    note: "Each one counts once, however it is split. Expenses are below zero.",
    columns: [day, text("Type"), text("Title"), text("Category"), text("Paid or received by"), money("Amount")],
    rows: rows.map(({ occurred_on, type, title, amount, category_name, paid_by }): Cell[] => [
      occurred_on,
      typeNames[type],
      title,
      category_name,
      nameOf(paid_by),
      type === "income" ? amount : -amount,
    ]),
    rowCount: total,
  };
}
