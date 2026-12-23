import assert from "node:assert/strict";
import { test } from "node:test";
import { neededBy, reachAtPace, reachTarget, recentPace, stepsAfter } from "./forecast.ts";

test("counts the contributions a goal still needs", () => {
  assert.deepEqual(reachTarget(1000, 100, "day", "2026-12-23"), { count: 10, day: "2027-01-02" });
  // The last one may be smaller, but it is still needed.
  assert.deepEqual(reachTarget(1001, 100, "week", "2026-12-23"), { count: 11, day: "2027-03-10" });
  assert.deepEqual(reachTarget(300, 100, "month", "2026-12-23"), { count: 3, day: "2027-03-23" });
  assert.equal(reachTarget(1000, 0, "day", "2026-12-23"), null);
  assert.equal(reachTarget(100_000_000, 1, "month", "2026-12-23"), null);
});

test("months keep their day, or end earlier", () => {
  assert.equal(stepsAfter("2026-12-31", 2, "month"), "2027-02-28");
  assert.equal(stepsAfter("2026-12-31", 3, "month"), "2027-03-31");
});

test("works out what a target date asks for, and that it is enough", () => {
  const [today, deadline] = ["2026-12-23", "2027-03-22"];
  assert.equal(neededBy(8900, deadline, "day", today), 100);
  assert.equal(neededBy(1201, deadline, "week", today), 101);
  assert.equal(neededBy(1000, deadline, "month", today), 500);
  assert.equal(neededBy(1000, "2026-12-25", "week", today), null);
  assert.equal(neededBy(1000, "2026-12-01", "day", today), null);
  for (const every of ["day", "week", "month"] as const) {
    const amount = neededBy(123_457, deadline, every, today)!;
    assert.ok(reachTarget(123_457, amount, every, today)!.day <= deadline);
  }
});

test("the pace covers 30 to 90 days and needs money added", () => {
  const pace = (net: number, firstOn: string | null) => recentPace({ net, firstOn, today: "2026-12-23" });
  assert.equal(pace(9000, "2025-01-01")?.days, 90);
  assert.equal(pace(9000, "2026-11-14")?.days, 40);
  assert.equal(pace(9000, "2026-12-22")?.days, 30);
  assert.equal(pace(9000, "2025-01-01")?.perMonth, 3044);
  assert.equal(pace(-100, "2025-01-01"), null);
  assert.equal(pace(0, null), null);
  assert.equal(reachAtPace(1000, 100, "2026-12-23"), "2027-01-02");
  assert.equal(reachAtPace(1_000_000, 0.01, "2026-12-23"), null);
});
