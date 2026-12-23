import assert from "node:assert/strict";
import { test } from "node:test";
import { today } from "./dates.ts";
import { calendarDay, optional, pageNumber, pastDay, pesoAmount } from "./validation.ts";

const problem = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.error?.issues[0].message ?? "accepted";

test("pesoAmount turns typed pesos into centavos and explains what it refuses", () => {
  assert.equal(pesoAmount.parse("1,500.50"), 150_050);
  assert.equal(pesoAmount.parse("1000000000"), 100_000_000_000);
  assert.match(problem(pesoAmount.safeParse("")), /Enter an amount, like/);
  assert.match(problem(pesoAmount.safeParse("0")), /above zero/);
  assert.match(problem(pesoAmount.safeParse("1000000000.01")), /or less/);
});

test("optional treats an empty input as not set, and still checks the rest", () => {
  const amount = optional(pesoAmount);
  assert.equal(amount.parse(""), null);
  assert.equal(amount.parse(undefined), null);
  assert.equal(amount.parse("5"), 500);
  assert.match(problem(amount.safeParse("abc")), /Enter an amount, like/);
  assert.match(problem(optional(calendarDay).safeParse("0202-12-23")), /Check the year/);
});

test("pastDay allows today in Manila and refuses tomorrow", () => {
  const tomorrow = new Date(Date.parse(today()) + 86_400_000).toISOString().slice(0, 10);
  assert.equal(pastDay.parse(today()), today());
  assert.match(problem(pastDay.safeParse(tomorrow)), /today or an earlier date/);
  assert.match(problem(pastDay.safeParse("2026-02-30")), /Choose a date/);
});

test("pageNumber falls back to the first page", () => {
  assert.equal(pageNumber.parse("3"), 3);
  for (const odd of [undefined, "0", "-2", "x", ["1", "2"]]) assert.equal(pageNumber.parse(odd), 1);
});
