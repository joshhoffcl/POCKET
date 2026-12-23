import assert from "node:assert/strict";
import { test } from "node:test";
import { formatPeso } from "../../lib/money.ts";
import { readSplit, splitShares } from "./split.ts";

test("shares add up to the amount, whatever the weights", () => {
  assert.deepEqual(splitShares(150_000, [1, 1, 1]), [50_000, 50_000, 50_000]);
  assert.deepEqual(splitShares(100, [1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(splitShares(1, [1, 1, 1]), [1, 0, 0]);
  assert.deepEqual(splitShares(90_000, [2, 1]), [60_000, 30_000]);
  // The leftover centavo goes to the largest remainder, not simply to the first person.
  assert.deepEqual(splitShares(10_001, [3333, 3333, 3334]), [3333, 3333, 3335]);
  // Products beyond what a double can hold exactly.
  assert.deepEqual(splitShares(100_000_000_000, [33_333_333_333, 66_666_666_667]), [33_333_333_333, 66_666_666_667]);

  for (let round = 0; round < 500; round++) {
    const amount = 1 + Math.floor(Math.random() * 10 ** (1 + (round % 11)));
    const weights = Array.from({ length: 1 + (round % 9) }, (_, i) => 1 + Math.floor(Math.random() * 10 ** (1 + ((round + i) % 8))));
    const shares = splitShares(amount, weights);
    assert.equal(shares.reduce((sum, share) => sum + share, 0), amount);
    assert.ok(shares.every((share) => share >= 0));
  }
});

test("a split is read from what people type, or explained", () => {
  const read = (method: Parameters<typeof readSplit>[0], values: string[], amount: number | null = 100_000) =>
    readSplit(method, values, amount, formatPeso);
  assert.deepEqual(read("equal", ["", ""]), { weights: [1, 1] });
  assert.deepEqual(read("exact", ["250", "₱750.00"]), { weights: [25_000, 75_000] });
  assert.deepEqual(read("percentage", ["33.33", "33.33%", "33.34"]), { weights: [3333, 3333, 3334] });
  assert.deepEqual(read("shares", ["2", "1"]), { weights: [2, 1] });

  assert.equal(read("equal", []).problem, "Choose at least one person to split with.");
  assert.equal(read("exact", ["250", "749.99"]).problem, "₱0.01 still to assign.");
  assert.equal(read("exact", ["250", "751"]).problem, "₱1.00 too much.");
  assert.equal(read("exact", ["250", ""]).problem, "Give each person an amount above zero.");
  assert.equal(read("exact", ["250"], null).problem, "Enter the expense’s amount first.");
  assert.equal(read("percentage", ["50", "50.5"]).problem, "0.5% too much.");
  assert.equal(read("percentage", ["-50", "150"]).problem, "Give each person a percentage above zero.");
  assert.equal(read("shares", ["1.5", "1"]).problem, "Give each person a whole number of shares, 1 or more.");
});
