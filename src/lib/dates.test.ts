import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, formatDateRange, monthsToDate, monthToDate, oneMonthAfter } from "./dates.ts";

test("adds a month the way PostgreSQL does", () => {
  assert.equal(oneMonthAfter("2026-12-01"), "2027-01-01");
  assert.equal(oneMonthAfter("2027-01-31"), "2027-02-28");
  assert.equal(oneMonthAfter("2028-01-31"), "2028-02-29");
  assert.equal(oneMonthAfter("2027-02-28"), "2027-03-28");
});

test("adds days across months and years", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays(oneMonthAfter("2027-02-01"), -1), "2027-02-28");
});

test("shows a period with both days", () => {
  // Intl puts thin spaces around the dash.
  assert.equal(formatDateRange("2026-12-01", "2026-12-31").replace(/\s/g, " "), "Dec 1 – 31, 2026");
});

test("compares a month with the same stretch of the month before", () => {
  const compare = (month: string, now: string) => Object.values(monthToDate(month, now)).join(" ");
  assert.equal(compare("2026-12", "2026-12-23"), "2026-12-01 2026-12-23 2026-11-01 2026-11-23");
  assert.equal(compare("2027-01", "2027-01-05"), "2027-01-01 2027-01-05 2026-12-01 2026-12-05");
  // Finished months, and the last day of a month, are compared with a whole month.
  assert.equal(compare("2026-11", "2026-12-23"), "2026-11-01 2026-11-30 2026-10-01 2026-10-31");
  assert.equal(compare("2027-02", "2027-02-28"), "2027-02-01 2027-02-28 2027-01-01 2027-01-31");
  // March 30 has no match in February.
  assert.equal(compare("2027-03", "2027-03-30"), "2027-03-01 2027-03-30 2027-02-01 2027-02-28");
});

test("compares several months with the same stretch before them", () => {
  const compare = (month: string, count: number, now: string) =>
    Object.values(monthsToDate(month, count, now)).join(" ");
  assert.equal(compare("2026-10", 3, "2026-12-23"), "2026-10-01 2026-12-23 2026-07-01 2026-09-23");
  assert.equal(compare("2026-01", 12, "2026-12-23"), "2026-01-01 2026-12-23 2025-01-01 2025-12-23");
  // On the last day of a month, whole months are compared, however long they are.
  assert.equal(compare("2026-09", 3, "2026-11-30"), "2026-09-01 2026-11-30 2026-06-01 2026-08-31");
  assert.equal(compare("2028-01", 12, "2028-02-29"), "2028-01-01 2028-02-29 2027-01-01 2027-02-28");
});
