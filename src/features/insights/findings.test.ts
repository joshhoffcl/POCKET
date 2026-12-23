import assert from "node:assert/strict";
import { test } from "node:test";
import { spendingFindings } from "./findings.ts";
import type { CategoryTotal, Spending } from "./types.ts";

const category = (name: string, amount: number, previous: number): CategoryTotal => ({
  id: name,
  name,
  icon: "receipt",
  type: "expense",
  amount,
  previous,
  count: 1,
});
const nothing: Spending = {
  current: { income: 0, expenses: 0, count: 0 },
  previous: { income: 0, expenses: 0, count: 0 },
  months: [],
  categories: [],
  days: { count: 0, top: null },
  recurring: [],
};
const months = (...expenses: number[]) =>
  expenses.map((amount, index) => ({ starts_on: `2026-${String(index + 1).padStart(2, "0")}-01`, income: 0, expenses: amount }));
const titles = (spending: Partial<Spending>, to = "2026-12-31") =>
  spendingFindings({ ...nothing, ...spending }, { to, compared: "November" }).map(({ title }) => title);

test("says nothing without records to rest on", () => {
  assert.deepEqual(titles({}), []);
  // A first period has nothing to be compared with.
  assert.deepEqual(
    titles({ current: { income: 0, expenses: 500, count: 1 }, categories: [category("Dining", 500, 0)], days: { count: 1, top: { day: "2026-12-01", amount: 500 } } }),
    [],
  );
});

test("compares spending with the period before", () => {
  const compare = (now: number, before: number) =>
    titles({ current: { income: 0, expenses: now, count: 1 }, previous: { income: 0, expenses: before, count: 1 } });
  assert.deepEqual(compare(150, 100), ["You spent 50% more than before"]);
  assert.deepEqual(compare(60, 100), ["You spent 40% less than before"]);
  assert.deepEqual(compare(104, 100), []);
});

test("points out the categories that moved the most", () => {
  const spending = {
    current: { income: 0, expenses: 10_000, count: 4 },
    previous: { income: 0, expenses: 10_000, count: 4 },
    categories: [category("Dining", 4000, 1000), category("Travel", 3500, 3400), category("Groceries", 2500, 5600)],
  };
  assert.deepEqual(titles(spending), ["Dining went up the most", "Groceries went down the most"]);
  assert.deepEqual(titles({ ...spending, categories: [category("Travel", 3000, 0), category("Dining", 7000, 7100)] }), [
    "Travel is new this time",
  ]);
});

test("a trend needs three steps between finished months", () => {
  assert.deepEqual(titles({ months: months(0, 0, 100, 200, 300, 400) }), [
    "Expenses rose 3 months in a row",
    "Jun 2026 was the highest-spending month",
  ]);
  assert.deepEqual(titles({ months: months(400, 300, 200, 100) }), [
    "Expenses fell 3 months in a row",
    "Jan 2026 was the highest-spending month",
  ]);
  // June isn't over yet, so its lower amount doesn't say anything.
  assert.deepEqual(titles({ months: months(500, 400, 450, 420, 410, 20) }, "2026-06-03"), [
    "Jan 2026 was the highest-spending month",
  ]);
  assert.deepEqual(titles({ months: months(0, 0, 0, 100, 200, 200) }), ["May 2026 was the highest-spending month"]);
});
