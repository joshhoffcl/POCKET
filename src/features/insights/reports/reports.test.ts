import assert from "node:assert/strict";
import { test } from "node:test";
import { reportToCsv } from "./csv.ts";
import type { Report } from "./model.ts";
import { exportHref, exportSchema, isComplete, reportPeriod } from "./schemas.ts";

const period = (type: Parameters<typeof reportPeriod>[0]["type"], from?: string, to?: string, now = "2026-12-23") => {
  const { from: first, to: last, bucket } = reportPeriod({ type, from, to }, now);
  return `${first} ${last} ${bucket}`;
};

test("monthly, quarterly and annual reports cover whole calendar periods", () => {
  assert.equal(period("monthly", "2026-02-17"), "2026-02-01 2026-02-28 month");
  assert.equal(period("monthly"), "2026-12-01 2026-12-23 month");
  assert.equal(period("quarterly", "2026-08-31"), "2026-07-01 2026-09-30 month");
  assert.equal(period("quarterly", "2026-10-01"), "2026-10-01 2026-12-23 month");
  assert.equal(period("quarterly", "2026-03-31"), "2026-01-01 2026-03-31 month");
  assert.equal(period("annual", "2024-05-05"), "2024-01-01 2024-12-31 month");
  // A day that hasn't come yet can't have records.
  assert.equal(period("annual", "2031-05-05"), "2026-01-01 2026-12-23 month");
  assert.equal(isComplete("quarterly", reportPeriod({ type: "quarterly", from: "2026-08-31" }, "2026-12-23")), true);
  assert.equal(isComplete("annual", reportPeriod({ type: "annual" }, "2026-12-23")), false);
});

test("other reports take any dates", () => {
  assert.equal(period("savings", "2026-10-15", "2026-11-02"), "2026-10-15 2026-11-02 month");
  assert.equal(period("savings", "2026-10-15"), "2026-10-15 2026-12-23 month");
  assert.equal(period("savings", undefined, "2026-10-15"), "2026-10-01 2026-10-15 month");
  assert.equal(period("savings"), "2026-12-01 2026-12-23 month");
  assert.equal(period("income-expense", "2020-01-01", "2026-12-23"), "2020-01-01 2026-12-23 year");
});

test("a download refuses filters it doesn't understand", () => {
  const valid = (input: object) => exportSchema.safeParse(input).success;
  assert.ok(valid({ format: "csv" }));
  assert.ok(valid({ format: "pdf", type: "shared", space: "3f0f3cbe-5a5f-4a5c-9d64-2f0c0e2b8a11" }));
  assert.ok(!valid({ format: "exe" }));
  assert.ok(!valid({ format: "csv", type: "everyone" }));
  assert.ok(!valid({ format: "csv", from: "2026-02-31" }));
  assert.ok(!valid({ format: "csv", space: "1 or 1=1" }));
  assert.equal(
    exportHref({ type: "savings", from: "2026-01-01" }, "csv"),
    "/insights/reports/export?type=savings&from=2026-01-01&format=csv",
  );
});

test("writes a CSV that spreadsheets add up and don't run", () => {
  const report: Report = {
    title: "Income and expenses",
    subject: "Personal",
    period: { from: "2026-12-01", to: "2026-12-23" },
    currency: "PHP",
    generatedAt: "2026-12-23T04:00:00Z",
    metrics: [
      { label: "Net", definition: "Income, less expenses.", value: -123_456, kind: "money" },
      { label: "Savings rate", definition: "A share.", value: null, kind: "percent" },
    ],
    sections: [
      {
        title: "Transactions",
        columns: [
          { label: "Date", kind: "date" },
          { label: "Title", kind: "text" },
          { label: "Amount", kind: "money" },
        ],
        rows: [
          ["2026-12-01", '=HYPERLINK("http://x","y")', -5],
          ["2026-12-02", "@sum, or \"not\"", 100_000_000_001],
          ["2026-12-03", "Kape\nat tinapay", 10_050],
          ["2026-12-04", "-10% sale", 100],
        ],
        total: ["", "Total", 0],
      },
    ],
  };
  const csv = reportToCsv(report);
  assert.ok(csv.startsWith("\uFEFFPOCKET,Income and expenses\r\n"));
  assert.ok(csv.includes('\r\nNet,-1234.56,PHP,"Income, less expenses."\r\nSavings rate,,%,A share.\r\n'));
  assert.ok(csv.includes("\r\n\r\nTransactions\r\nDate,Title,Amount (PHP)\r\n"));
  assert.ok(csv.includes(`2026-12-01,"'=HYPERLINK(""http://x"",""y"")",-0.05\r\n`));
  assert.ok(csv.includes(`2026-12-02,"'@sum, or ""not""",1000000000.01\r\n`));
  assert.ok(csv.includes('2026-12-03,"Kape\nat tinapay",100.50\r\n'));
  assert.ok(csv.includes("2026-12-04,'-10% sale,1.00\r\n,Total,0.00\r\n"));
});
