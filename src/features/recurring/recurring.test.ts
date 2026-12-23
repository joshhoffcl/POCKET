import assert from "node:assert/strict";
import { test } from "node:test";
import { daysPlanned, describeSchedule, frequencyOf, plannedTotals } from "./schedule.ts";
import { recurringSchema } from "./schemas.ts";

const plan = {
  every: 1, unit: "month" as const, starts_on: "2026-10-31", ends_on: null, next_on: "2026-12-31", next_step: 2, paused_at: null,
};

test("schedules have plain names", () => {
  assert.equal(describeSchedule({ every: 3, unit: "month" }), "Every quarter");
  assert.equal(describeSchedule({ every: 2, unit: "week" }), "Every 2 weeks");
  assert.equal(frequencyOf({ every: 12, unit: "month" }), "yearly");
  assert.equal(frequencyOf({ every: 2, unit: "month" }), "custom");
});

test("planned days are counted from the first one, so the 31st comes back", () => {
  assert.deepEqual(daysPlanned(plan, "2027-04-01"), ["2026-12-31", "2027-01-31", "2027-02-28", "2027-03-31"]);
  assert.deepEqual(daysPlanned({ ...plan, unit: "week", every: 2, starts_on: "2026-12-24", next_on: "2026-12-24", next_step: 0 }, "2027-01-21"), ["2026-12-24", "2027-01-07", "2027-01-21"]);
});

test("nothing is planned while paused, after the last day, or once finished", () => {
  assert.deepEqual(daysPlanned({ ...plan, paused_at: "2026-12-01T00:00:00Z" }, "2027-04-01"), []);
  assert.deepEqual(daysPlanned({ ...plan, ends_on: "2027-01-30" }, "2027-04-01"), ["2026-12-31"]);
  assert.deepEqual(daysPlanned({ ...plan, next_on: null }, "2027-04-01"), []);
});

test("planned totals keep income and expenses apart", () => {
  const plans = [{ ...plan, type: "expense" as const, amount: 1_000_050 }, { ...plan, type: "income" as const, amount: 2_500_000 }];
  assert.deepEqual(plannedTotals(plans, "2027-01-31"), { income: 5_000_000, expense: 2_000_100 });
});

const typed = {
  id: "3f0e1c1e-6f0b-4b53-9d5e-0a3c5f1b2d4e", type: "expense", title: "Rent", amount: "12,000", categoryId: "3f0e1c1e-6f0b-4b53-9d5e-0a3c5f1b2d4f",
  frequency: "quarterly", startsOn: "2027-01-05", endsOn: "", remindDays: "3", mode: "ask", paymentMethod: "", notes: "",
};

test("a plan is only automatic when that was chosen", () => {
  const { every, unit, mode, endsOn } = recurringSchema.parse(typed);
  assert.deepEqual([every, unit, mode, endsOn], [3, "month", "ask", null]);
  assert.equal(recurringSchema.parse({ ...typed, mode: "yes" }).mode, "ask");
  assert.equal(recurringSchema.parse({ ...typed, mode: undefined }).mode, "ask");
  assert.equal(recurringSchema.parse({ ...typed, mode: "automatic" }).mode, "automatic");
});

test("impossible plans are refused, with the field at fault", () => {
  const faults = (more: object) => recurringSchema.safeParse({ ...typed, ...more }).error?.issues.map(({ path }) => path.join()) ?? [];
  assert.deepEqual(faults({ endsOn: "2027-01-04" }), ["endsOn"]);
  assert.deepEqual(faults({ frequency: "custom", every: "0", unit: "day" }), ["every"]);
  assert.deepEqual(faults({ frequency: "custom", every: "2", unit: "hour" }), ["unit"]);
  assert.deepEqual(faults({ frequency: "often" }), ["frequency"]);
  assert.deepEqual(faults({ remindDays: "30" }), ["remindDays"]);
  assert.deepEqual(faults({ amount: "0" }), ["amount"]);
});
