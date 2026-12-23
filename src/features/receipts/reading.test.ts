import assert from "node:assert/strict";
import { test } from "node:test";
import { receiptInstructions, reportReceipt, toReading } from "./reading.ts";

const context = { categories: [{ id: "c-dining", name: "Dining" }], today: "2026-12-23" };
const report = {
  is_receipt: true,
  merchant: "Jollibee  SM Baguio\n",
  date: "2026-12-20",
  currency: "PHP",
  total: "1,234.50",
  tax: "132.27",
  reference: "OR 000123",
  payment_method: "e-wallet",
  category: "dining",
  items: [{ name: "Chickenjoy", amount: "₱199.00" }, { name: "Extra rice" }],
  confidence: "high",
};

test("a clear receipt is read into centavos, a real category and a clean name", () => {
  assert.deepEqual(toReading(report, context), {
    isReceipt: true,
    merchant: "Jollibee SM Baguio",
    date: "2026-12-20",
    currency: "PHP",
    total: 123450,
    tax: 13227,
    reference: "OR 000123",
    paymentMethod: "e-wallet",
    categoryId: "c-dining",
    items: [{ name: "Chickenjoy", amount: 19900 }, { name: "Extra rice", amount: null }],
    confidence: "high",
    unsure: [],
  });
});

test("impossible values are left out and named, the rest stays", () => {
  const reading = toReading(
    { ...report, date: "2027-01-05", total: "-50", tax: "9e9", payment_method: "bitcoin", category: "Hacking", items: "none" },
    context,
  );
  assert.ok(reading);
  assert.deepEqual([reading.date, reading.total, reading.tax, reading.paymentMethod, reading.categoryId], [null, null, null, null, null]);
  assert.deepEqual(reading.items, []);
  assert.deepEqual(reading.unsure, ["date", "total", "tax"]);
  assert.equal(reading.confidence, "low");
  assert.equal(reading.merchant, "Jollibee SM Baguio");
});

test("amounts nobody can be sure of are not guessed", () => {
  for (const total of ["1.234,50", "12 or 15", "0", "1e3", "", "9999999999999"]) {
    assert.equal(toReading({ ...report, total }, context)?.total, null, total);
  }
  for (const [total, centavos] of [["P250", 25000], ["PHP 1,250.75", 125075], ["₱ 80.5", 8050]] as const) {
    assert.equal(toReading({ ...report, total }, context)?.total, centavos, total);
  }
});

test("tax above the total is a misreading", () => {
  assert.deepEqual(toReading({ ...report, tax: "1,234.50" }, context)?.unsure, ["tax"]);
});

test("one missing main field lowers the confidence, and something else than a receipt has none", () => {
  assert.equal(toReading({ ...report, merchant: "" }, context)?.confidence, "medium");
  assert.equal(toReading({ ...report, is_receipt: false }, context)?.confidence, "low");
});

test("a report that isn't one is refused, an empty one just has nothing", () => {
  assert.equal(toReading("total: 5", context), null);
  assert.equal(toReading(null, context), null);
  assert.equal(toReading({}, context)?.isReceipt, false);
});

test("long text is cut and control characters never reach the database", () => {
  const reading = toReading({ ...report, merchant: "A\u0000B" + "x".repeat(500), items: Array(500).fill({ name: "n".repeat(900) }) }, context);
  assert.ok(reading && reading.merchant.length === 120 && reading.merchant.startsWith("A B"));
  assert.ok(reading.items.length === 60 && JSON.stringify(reading).length < 16_000);
});

test("the model is told the categories, and gets a plain schema", () => {
  assert.match(receiptInstructions(["Dining", "Travel"], "2026-12-23"), /Categories: Dining, Travel\./);
  assert.deepEqual(Object.keys(reportReceipt.parameters).sort(), ["properties", "required", "type"]);
});
