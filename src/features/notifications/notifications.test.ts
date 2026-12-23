import assert from "node:assert/strict";
import { test } from "node:test";
import { groupByDay } from "./groups.ts";
import { notificationPath } from "./links.ts";
import type { Notification } from "./types.ts";

let count = 0;
const one = (type: Notification["type"], created_at: string, more: Partial<Notification> = {}): Notification => ({
  id: String(++count), type, space_id: null, entity_id: "e", text: "", amount: null, from_date: null, to_date: null, read_at: null, created_at, shared_spaces: null, ...more,
});

test("days are Manila days", () => {
  // 16:30 UTC is half past midnight in Manila.
  const days = groupByDay([one("goal_milestone", "2026-12-22T16:30:00Z"), one("goal_milestone", "2026-12-22T15:30:00Z")], "2026-12-23");
  assert.deepEqual(days.map(({ day, label }) => [day, label]), [["2026-12-23", "Today"], ["2026-12-22", "Dec 22, 2026"]]);
});

test("three in a row of one kind from one space fold, two don't, and nothing moves", () => {
  const at = "2026-12-23T01:00:00Z";
  const list = [
    one("transaction_created", at, { space_id: "a" }), one("transaction_created", at, { space_id: "a" }), one("transaction_created", at, { space_id: "a" }),
    one("transaction_created", at, { space_id: "b" }), one("transaction_created", at, { space_id: "b" }),
    one("budget_near_limit", at), one("transaction_created", at, { space_id: "b" }),
  ];
  const [{ groups }] = groupByDay(list, "2026-12-23");
  assert.deepEqual(groups.map((group) => group.length), [3, 1, 1, 1, 1]);
  assert.deepEqual(groups.flat(), list);
  assert.deepEqual(groupByDay([], "2026-12-23"), []);
});

test("a notification opens what it is about, in the space or among your own records", () => {
  const link = (type: Notification["type"], more: Partial<Notification> = {}) => notificationPath(one(type, "", more));
  assert.equal(link("goal_completed"), "/goals/e");
  assert.equal(link("goal_completed", { space_id: "s" }), "/spaces/s/goals/e");
  assert.equal(link("budget_over_limit"), "/budgets");
  assert.equal(link("split_assigned", { space_id: "s" }), "/spaces/s/transactions/e");
  assert.equal(link("receipt_read"), "/transactions/receipts/e");
  assert.equal(link("invitation_received", { space_id: "s" }), "/spaces");
  assert.equal(link("summary_money", { from_date: "2026-12-14", to_date: "2026-12-20" }), "/insights?period=custom&from=2026-12-14&to=2026-12-20");
});
