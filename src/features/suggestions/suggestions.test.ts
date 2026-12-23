import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDateRange } from "../../lib/dates.ts";
import type { BudgetInPeriod, GoalInsight, Spending } from "../insights/types.ts";
import { buildSuggestions, type SuggestionData } from "./suggestions.ts";

const today = "2026-12-23";
const month = (starts_on: string, income: number, expenses: number) => ({ starts_on, income, expenses });
const spending = (more: Partial<Spending> = {}): Spending => ({
  current: { income: 0, expenses: 0, count: 0 },
  previous: { income: 0, expenses: 0, count: 0 },
  months: [],
  categories: [],
  days: { count: 0, top: null },
  recurring: [],
  ...more,
});
const goal = (more: Partial<GoalInsight> = {}): GoalInsight => ({
  id: "g1",
  name: "Laptop",
  status: "active",
  target_amount: 6_000_000,
  target_date: "2027-03-23",
  balance: 3_000_000,
  remaining: 3_000_000,
  progress: 50,
  contributions: 0,
  previous: 0,
  recent_net: 0,
  first_on: null,
  ...more,
});
const budget = (more: Partial<BudgetInPeriod>): BudgetInPeriod => ({
  id: "b1",
  name: "Eating out",
  category_id: "dining",
  category_name: "Dining",
  category_icon: "utensils",
  amount: 300_000,
  spent: 0,
  starts_on: "2026-12-01",
  ends_on: "2026-12-31",
  ...more,
});
const data = (more: Partial<SuggestionData> = {}): SuggestionData => ({
  today,
  savings: {
    current: { contributions: 0, withdrawals: 0, contribution_count: 0 },
    previous: { contributions: 0, withdrawals: 0, contribution_count: 0 },
    months: [],
    goals: [],
    recent: [],
  },
  emergencyGoals: new Set(),
  thisMonth: spending(),
  finished: spending(),
  finishedBudgets: [],
  currentBudgets: [],
  ...more,
});
const withGoals = (goals: GoalInsight[], more: Partial<SuggestionData> = {}) =>
  data({ ...more, savings: { ...data().savings, ...more.savings, goals } });
/** Three finished months: ₱40,000 in and ₱28,000 out on average. */
const months = spending({
  current: { income: 12_000_000, expenses: 8_400_000, count: 30 },
  months: [month("2026-09-01", 4_000_000, 3_000_000), month("2026-10-01", 4_000_000, 2_600_000), month("2026-11-01", 4_000_000, 2_800_000)],
});
const find = (given: SuggestionData, key: string) => buildSuggestions(given).suggestions.find((one) => one.key.startsWith(key));
const figure = (given: SuggestionData, key: string, label: string) => find(given, key)?.figures.find(([name]) => name === label)?.[1];

test("without records there are no suggestions, only what is missing", () => {
  const { suggestions, missing } = buildSuggestions(data());
  assert.deepEqual(suggestions, []);
  assert.equal(missing.length, 2);
});

test("a goal gets a monthly, weekly and daily amount that fills it exactly in time", () => {
  const given = withGoals([goal()], { finished: months });
  assert.equal(find(given, "goal:g1")?.title, "Add ₱10,000.00 a month to reach “Laptop” in time");
  assert.equal(figure(given, "goal:g1", "Each month"), "₱10,000.00");
  assert.equal(figure(given, "goal:g1", "Each week"), "₱2,500.00"); // 90 days hold 12 full weeks
  assert.equal(figure(given, "goal:g1", "Each day"), "₱333.34"); // rounded up, or it would fall short
  assert.equal(find(given, "goal:g1")?.progress?.value, 50);
});

test("a goal that needs more than what is usually left over is called hard to reach, not affordable", () => {
  const given = withGoals([goal({ remaining: 6_000_000, balance: 0 })], { finished: months });
  const found = find(given, "goal:g1");
  assert.equal(found?.title, "Mar 23, 2027 looks hard to reach for “Laptop”");
  assert.match(found!.explanation, /more than the ₱12,000\.00 a month you had left over on average/);
  assert.ok(found!.assumptions.some((text) => text.includes("isn’t all free to save")));
});

test("someone who spends everything isn't told that something is left over", () => {
  const finished = spending({ months: [month("2026-11-01", 2_000_000, 2_500_000)] });
  assert.match(find(withGoals([goal()], { finished }), "goal:")!.explanation, /nothing was left over/);
});

test("income that isn't recorded is named as missing, and nothing is compared with it", () => {
  const finished = spending({ months: [month("2026-11-01", 0, 2_500_000)] });
  const given = withGoals([goal()], { finished });
  assert.ok(buildSuggestions(given).missing.some((text) => text.startsWith("Whether your goals fit your income")));
  assert.equal(figure(given, "goal:", "Left over in a usual month"), undefined);
});

test("the recent pace decides whether a goal is on track", () => {
  const onTrack = withGoals([goal({ recent_net: 4_500_000, first_on: "2026-06-01" })]);
  assert.equal(find(onTrack, "goal:")?.title, "“Laptop” is on track for Mar 23, 2027");
  const behind = withGoals([goal({ recent_net: 300_000, first_on: "2026-06-01" })]);
  assert.match(find(behind, "goal:")!.explanation, /At your recent pace it would be reached around/);
});

test("deadlines: passed, tomorrow, and none", () => {
  assert.equal(find(withGoals([goal({ target_date: "2026-12-01" })]), "goal:")?.title, "“Laptop” is past its deadline");
  const tomorrow = withGoals([goal({ target_date: "2026-12-24" })]);
  assert.equal(find(tomorrow, "goal:")?.title, "Add ₱30,000.00 a day to reach “Laptop” in time");
  assert.equal(figure(tomorrow, "goal:", "Each month"), "Less than a month left");
  const { suggestions, missing } = buildSuggestions(withGoals([goal({ target_date: null })]));
  assert.equal(suggestions.length, 0);
  assert.ok(missing.some((text) => text.includes("“Laptop” needs each month")));
});

test("completed and archived goals need nothing", () => {
  assert.equal(find(withGoals([goal({ status: "completed", remaining: 0 }), goal({ status: "archived" })]), "goal"), undefined);
});

test("several goals are also weighed together", () => {
  const given = withGoals([goal(), goal({ id: "g2", name: "Trip" })], { finished: months });
  assert.equal(figure(given, "goals-together", "All goals, each month"), "₱20,000.00");
  assert.equal(figure(given, "goals-together", "Usually left over"), "₱12,000.00");
  assert.equal(find(withGoals([goal()], { finished: months }), "goals-together"), undefined);
});

test("a budget near its limit says what is left for each day, one over it says by how much", () => {
  const near = data({ currentBudgets: [budget({ spent: 255_000 })] });
  assert.equal(find(near, "budget:")?.title, "“Eating out” has ₱450.00 left");
  assert.equal(figure(near, "budget:", "Left for each day"), "₱50.00"); // Dec 23 to 31 is nine days
  const over = data({ currentBudgets: [budget({ spent: 312_050 })] });
  assert.equal(find(over, "budget:")?.title, "“Eating out” is ₱120.50 over its limit");
  assert.equal(find(data({ currentBudgets: [budget({ spent: 200_000 })] }), "budget:"), undefined);
  assert.equal(find(data({ currentBudgets: [budget({ spent: 300_000, ends_on: "2026-12-22" })] }), "budget:"), undefined);
});

test("emergency savings are measured in months of usual expenses, never rounded up", () => {
  const given = withGoals([goal({ balance: 5_500_000, target_date: null })], { finished: months, emergencyGoals: new Set(["g1"]) });
  assert.equal(find(given, "emergency")?.title, "Your emergency savings cover 1.9 months of expenses");
  assert.equal(figure(given, "emergency", "Still to go"), "₱29,000.00");
  assert.equal(find(data({ finished: months }), "emergency")?.title, "You have no goal for emergencies yet");
  assert.equal(find(data(), "emergency"), undefined);
});

test("only flexible categories that rose clearly are worth a look", () => {
  const category = (name: string, amount: number, previous: number) => ({ id: name, name, icon: "x", type: "expense" as const, amount, previous, count: 1 });
  const thisMonth = spending({
    current: { income: 0, expenses: 1_000_000, count: 9 },
    categories: [category("Dining", 300_000, 200_000), category("Rent and home", 500_000, 100_000), category("Shopping", 101_000, 100_000), category("Travel", 90_000, 0)],
  });
  const keys = buildSuggestions(data({ thisMonth })).suggestions.map(({ key }) => key);
  assert.deepEqual(keys, ["spending:Dining:2026-12"]);
  assert.equal(figure(data({ thisMonth }), "spending", "Difference"), "₱1,000.00 more (50%)");
  assert.equal(figure(data({ thisMonth }), "spending", `In ${formatDateRange("2026-11-01", "2026-11-23")}`), "₱2,000.00");
});

test("limits are compared with what finished budgets really used", () => {
  const past = (id: string, starts_on: string, ends_on: string, spent: number) => budget({ id, starts_on, ends_on, spent });
  const low = data({ finishedBudgets: [past("1", "2026-10-01", "2026-10-31", 350_000), past("2", "2026-11-01", "2026-11-30", 370_000)] });
  assert.equal(find(low, "budget-fit")?.title, "Your Dining budget is often too low");
  assert.equal(figure(low, "budget-fit", "Spent, on average"), "₱3,600.00");
  const roomy = data({ finishedBudgets: [past("1", "2026-10-01", "2026-10-31", 50_000), past("2", "2026-11-01", "2026-11-30", 90_000)] });
  assert.equal(find(roomy, "budget-fit")?.title, "Your Dining budget has room to spare");
  // One that still runs isn't evidence yet.
  assert.equal(find(data({ finishedBudgets: [past("1", "2026-10-01", "2026-10-31", 50_000), past("2", "2026-11-15", "2026-12-31", 0)] }), "budget-fit"), undefined);
});

test("consistency counts from the first contribution, without this month", () => {
  const saved = (starts_on: string, contributions: number) => ({ starts_on, contributions, withdrawals: 0, balance: 0 });
  const savings = { ...data().savings, months: [saved("2026-07-01", 0), saved("2026-08-01", 100_000), saved("2026-09-01", 0), saved("2026-10-01", 200_000), saved("2026-11-01", 100_000), saved("2026-12-01", 0)] };
  const found = find(data({ savings }), "consistency");
  assert.equal(found?.title, "You added to your goals in 3 of 4 months");
  assert.match(found!.explanation, /Nothing was added in Sep 2026\. On average you added ₱1,000\.00 a month\./);
});

test("every suggestion explains itself, and none promises anything", () => {
  const all = buildSuggestions(withGoals([goal(), goal({ id: "g2", target_date: "2026-01-01" })], { finished: months, emergencyGoals: new Set(["g1"]), currentBudgets: [budget({ spent: 300_000 })] })).suggestions;
  assert.ok(all.length >= 4);
  assert.equal(new Set(all.map(({ key }) => key)).size, all.length);
  for (const { title, explanation, figures, period, step, assumptions, key } of all) {
    assert.ok(title && explanation && figures.length && period && step.href.startsWith("/") && assumptions.length, key);
    assert.doesNotMatch([title, explanation, step.text].join(" "), /guarantee|certain(ly)?\b|definitely|will reach|undefined|NaN/i, key);
  }
});
