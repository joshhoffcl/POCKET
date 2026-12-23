import assert from "node:assert/strict";
import { test } from "node:test";
import { budgetsByCategory } from "./budgets.ts";

const budget = (category: string, amount: number, spent: number) => ({
  id: `${category}${amount}${spent}`,
  name: category,
  category_id: category,
  category_name: category,
  category_icon: "receipt",
  amount,
  spent,
  starts_on: "2026-12-01",
  ends_on: "2026-12-31",
});

test("adds budgets up by category, the most used first", () => {
  const result = budgetsByCategory([
    budget("Dining", 100, 40),
    budget("Bills", 100, 0),
    budget("Dining", 100, 130),
    budget("Groceries", 100, 101),
    budget("Transport", 100, 84),
  ]);
  assert.deepEqual(
    result.map(({ name, amount, spent, use, count, overCount }) => [name, amount, spent, use, count, overCount]),
    [
      ["Groceries", 100, 101, "over", 1, 1],
      // One month went over, but both together are only close to the limit.
      ["Dining", 200, 170, "near-limit", 2, 1],
      ["Transport", 100, 84, "on-track", 1, 0],
      ["Bills", 100, 0, "unused", 1, 0],
    ],
  );
});
