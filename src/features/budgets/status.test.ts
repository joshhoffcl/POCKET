import assert from "node:assert/strict";
import { test } from "node:test";
import { budgetStatus } from "./status.ts";

test("budgetStatus changes at 85% and only past 100%", () => {
  assert.equal(budgetStatus({ spent: 8_499, limit: 10_000 }), "on-track");
  assert.equal(budgetStatus({ spent: 8_500, limit: 10_000 }), "near-limit");
  assert.equal(budgetStatus({ spent: 10_000, limit: 10_000 }), "near-limit");
  assert.equal(budgetStatus({ spent: 10_001, limit: 10_000 }), "over");
});
