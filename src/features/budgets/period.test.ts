import assert from "node:assert/strict";
import { test } from "node:test";
import { lastDayOf, nextPeriod } from "./period.ts";
import { budgetSchema, sharedBudgetSchema } from "./schemas.ts";

test("a period ends a week or a month after it starts, and the next one follows on", () => {
  assert.equal(lastDayOf("weekly", "2026-12-28"), "2027-01-03");
  assert.equal(lastDayOf("monthly", "2027-01-31"), "2027-02-27");
  assert.equal(lastDayOf("custom", "2026-12-28"), null);
  assert.equal(lastDayOf("monthly", ""), null);
  assert.deepEqual(nextPeriod({ period: "monthly", starts_on: "2026-12-01", ends_on: "2026-12-31" }), {
    startsOn: "2027-01-01",
    endsOn: "2027-01-31",
  });
  assert.deepEqual(nextPeriod({ period: "custom", starts_on: "2026-12-24", ends_on: "2027-01-02" }), {
    startsOn: "2027-01-03",
    endsOn: "2027-01-12",
  });
});

test("a budget can't outlast its period", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const fields = { id, name: "Food", categoryId: id, amount: "500", startsOn: "2026-12-01" };
  const shared = (period: string, endsOn: string) =>
    sharedBudgetSchema.safeParse({ ...fields, spaceId: id, period, endsOn }).error?.issues[0].message;
  assert.equal(shared("weekly", "2026-12-07"), undefined);
  assert.equal(shared("weekly", "2026-12-08"), "A weekly budget covers one week at most.");
  assert.equal(shared("monthly", "2026-12-31"), undefined);
  assert.equal(shared("monthly", "2027-01-01"), "A monthly budget covers one month at most.");
  assert.equal(shared("custom", "2027-06-30"), undefined);
  assert.equal(shared("custom", "2026-11-30"), "Choose the start date or a later day.");
  assert.ok(shared("yearly", "2026-12-31"));
  assert.equal(
    budgetSchema.safeParse({ ...fields, endsOn: "2027-01-01" }).error?.issues[0].message,
    "A monthly budget covers one month at most.",
  );
});
