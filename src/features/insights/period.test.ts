import assert from "node:assert/strict";
import { test } from "node:test";
import { bucketLabel, periodSchema, resolvePeriod } from "./period.ts";

const resolve = (params: Record<string, string>, now: string) =>
  Object.values(resolvePeriod(periodSchema.parse(params), now)).join(" ");

test("weeks start on Monday and are compared with the same days", () => {
  assert.equal(resolve({ period: "this-week" }, "2026-12-23"), "2026-12-21 2026-12-23 2026-12-14 2026-12-16 day");
  assert.equal(resolve({ period: "this-week" }, "2026-12-21"), "2026-12-21 2026-12-21 2026-12-14 2026-12-14 day");
  assert.equal(resolve({ period: "this-week" }, "2026-12-27"), "2026-12-21 2026-12-27 2026-12-14 2026-12-20 day");
});

test("months and years run up to today", () => {
  assert.equal(resolve({}, "2026-12-23"), "2026-12-01 2026-12-23 2026-11-01 2026-11-23 day");
  assert.equal(resolve({ period: "last-month" }, "2027-01-05"), "2026-12-01 2026-12-31 2026-11-01 2026-11-30 day");
  assert.equal(resolve({ period: "last-3-months" }, "2027-01-05"), "2026-11-01 2027-01-05 2026-08-01 2026-10-05 month");
  assert.equal(resolve({ period: "last-6-months" }, "2026-12-23"), "2026-07-01 2026-12-23 2026-01-01 2026-06-23 month");
  assert.equal(resolve({ period: "this-year" }, "2026-12-23"), "2026-01-01 2026-12-23 2025-01-01 2025-12-23 month");
  assert.equal(resolve({ period: "this-year" }, "2027-01-05"), "2027-01-01 2027-01-05 2026-01-01 2026-01-05 day");
});

test("custom dates are compared with as many days before them", () => {
  const custom = (from: string, to: string) => resolve({ period: "custom", from, to }, "2026-12-23");
  assert.equal(custom("2026-12-10", "2026-12-19"), "2026-12-10 2026-12-19 2026-11-30 2026-12-09 day");
  assert.equal(custom("2026-12-19", "2026-12-10"), custom("2026-12-10", "2026-12-19"));
  assert.equal(custom("2026-12-20", "2027-05-01"), "2026-12-20 2026-12-23 2026-12-16 2026-12-19 day");
  assert.equal(custom("2020-01-01", "2026-12-23").split(" ")[4], "year");
});

test("a period that makes no sense becomes this month", () => {
  const thisMonth = resolve({}, "2026-12-23");
  assert.equal(resolve({ period: "forever" }, "2026-12-23"), thisMonth);
  assert.equal(resolve({ period: "custom", from: "2026-12-10" }, "2026-12-23"), thisMonth);
  assert.equal(resolve({ period: "custom", from: "2026-02-31", to: "' or 1=1" }, "2026-12-23"), thisMonth);
});

test("names bars", () => {
  assert.equal(bucketLabel("2026-12-01", "month"), "Dec 2026");
  assert.equal(bucketLabel("2026-12-01", "month", true), "Dec");
  assert.equal(bucketLabel("2026-12-03", "day", true), "Dec 3");
  assert.equal(bucketLabel("2026-01-01", "year"), "2026");
});
