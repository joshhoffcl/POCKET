import { formatDate } from "../../../lib/dates.ts";
import { type Currency, formatMoney } from "../../../lib/money.ts";
import type { Period } from "../period.ts";

/** How a value is written. Money is integer centavos and dates are YYYY-MM-DD until then. */
export type Kind = "text" | "date" | "money" | "percent" | "count";
export type Cell = string | number | null;
export type Column = { label: string; kind: Kind };

export type Section = {
  title: string;
  note?: string;
  columns: Column[];
  rows: Cell[][];
  total?: Cell[];
  /** How many rows there are, when only the first ones are here. */
  rowCount?: number;
  /** Draws the first two money columns as bars above the table. */
  isTimeline?: boolean;
};

/** The one description of a report. The preview, the CSV and the PDF all write this down. */
export type Report = {
  title: string;
  /** Whose it is and what it is narrowed to. */
  subject: string;
  period: Pick<Period, "from" | "to">;
  currency: Currency;
  generatedAt: string;
  metrics: { label: string; definition: string; value: number | null; kind: Kind }[];
  sections: Section[];
};

export function formatCell(value: Cell, kind: Kind, currency: Currency): string {
  if (value === null) return "–";
  if (typeof value === "string") return kind === "date" ? formatDate(value) : value;
  if (kind === "money") return formatMoney(value, currency);
  return kind === "percent" ? `${value}%` : value.toLocaleString("en-PH");
}
