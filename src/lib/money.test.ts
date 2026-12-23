import assert from "node:assert/strict";
import { test } from "node:test";
import { currencySymbol, describeChange, formatMoney, formatMoneyCompact, formatPeso, parsePeso, percentChange, percentOf, toPesoInput } from "./money.ts";

test("formatPeso renders centavos as Philippine pesos", () => {
  assert.equal(formatPeso(8_425_075), "₱84,250.75");
  assert.equal(formatPeso(5), "₱0.05");
  assert.equal(formatPeso(-184_550), "-₱1,845.50");
  assert.equal(formatPeso(2_100_000, { signed: true }), "+₱21,000.00");
  assert.equal(formatPeso(0, { signed: true }), "₱0.00");
});

test("formatMoney names the currency when it isn't the peso", () => {
  assert.equal(formatMoney(150_050, "PHP"), "₱1,500.50");
  assert.equal(formatMoney(-150_050, "HKD"), "-HK$1,500.50");
  assert.equal(formatMoney(150_050, "USD", { signed: true }), "+$1,500.50");
  assert.equal(currencySymbol("PHP"), "₱");
});

test("formatPeso rejects amounts that are not whole centavos", () => {
  assert.throws(() => formatPeso(10.5), RangeError);
  assert.throws(() => formatPeso(Number.NaN), RangeError);
  assert.throws(() => formatPeso(Number.MAX_SAFE_INTEGER + 1), RangeError);
});

test("parsePeso reads typed amounts exactly", () => {
  assert.equal(parsePeso("1500"), 150_000);
  assert.equal(parsePeso(" ₱1,500.50 "), 150_050);
  assert.equal(parsePeso("0.07"), 7);
  assert.equal(parsePeso("19.9"), 1_990);
  assert.equal(parsePeso("1,000,000.01"), 100_000_001);
});

test("parsePeso refuses anything ambiguous", () => {
  for (const text of ["", "abc", "-5", "1,50", "1.234", "1e5", "1 500", "10,00.5", "99999999999999999999"]) {
    assert.equal(parsePeso(text), null, text);
  }
});

test("toPesoInput survives a round trip", () => {
  for (const centavos of [1, 10, 1_990, 150_000, 150_050, 100_000_000_000]) {
    assert.equal(parsePeso(toPesoInput(centavos)), centavos);
  }
});

test("percentOf rounds down and survives an empty target", () => {
  assert.equal(percentOf(9_999, 10_000), 99);
  assert.equal(percentOf(12_000, 10_000), 120);
  assert.equal(percentOf(500, 0), 0);
});

test("describeChange states the direction in words", () => {
  assert.equal(describeChange(100, 250), "₱1.50 less");
  assert.equal(describeChange(250, 100), "₱1.50 more");
  assert.equal(describeChange(100, 100), "No change");
});

test("gives a percentage only where it means something", () => {
  assert.equal(percentChange(150, 100), 50);
  assert.equal(percentChange(0, 100), -100);
  assert.equal(percentChange(100, 0), null);
  assert.equal(percentChange(-50, 100), null);
  assert.equal(percentChange(50, -100), null);
  assert.equal(percentChange(1001, 1000), null);
  assert.equal(percentChange(5000, 100), null);
});

test("shortens amounts for chart axes", () => {
  assert.equal(formatMoneyCompact(0, "PHP"), "₱0");
  assert.equal(formatMoneyCompact(1_250_000, "PHP"), "₱12.5K");
  assert.equal(formatMoneyCompact(-150_000_000, "PHP"), "-₱1.5M");
});
