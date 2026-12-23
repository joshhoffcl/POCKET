import { formatDateTime } from "../../../lib/dates.ts";
import type { Cell, Column, Report } from "./model.ts";

/** The whole report as one CSV: a few lines about it, then every table under its own title. */
export function reportToCsv({ title, subject, period, currency, generatedAt, metrics, sections }: Report): string {
  const lines: string[][] = [
    ["POCKET", title],
    ["Covers", subject],
    ["First day", period.from],
    ["Last day", period.to],
    ["Currency", currency],
    ["Generated", `${formatDateTime(generatedAt)} (Manila)`],
    [],
    ["Summary"],
    ["Figure", "Value", "Unit", "What it means"],
    ...metrics.map(({ label, definition, value, kind }) => [
      label,
      plain(value, kind),
      kind === "money" ? currency : kind === "percent" ? "%" : "",
      definition,
    ]),
  ].map((line) => line.map(quoted));
  for (const { title, note, columns, rows, total } of sections) {
    const write = (row: Cell[]) =>
      row.map((cell, index) => (columns[index].kind === "text" ? quoted(cell ?? "") : plain(cell, columns[index].kind)));
    lines.push([], [quoted(title)]);
    if (note) lines.push([quoted(note)]);
    lines.push(columns.map((column) => quoted(header(column, currency))), ...rows.map(write));
    if (total) lines.push(write(total));
  }
  // The mark at the start makes Excel read it as UTF-8.
  return `\uFEFF${lines.map((line) => line.join(",")).join("\r\n")}\r\n`;
}

const header = ({ label, kind }: Column, currency: string) =>
  kind === "money" ? `${label} (${currency})` : kind === "percent" ? `${label} (%)` : label;

/** Numbers a spreadsheet can add up: 1234.50, without a sign for the currency or commas. */
const plain = (value: Cell, kind: Column["kind"]) =>
  value === null ? "" : kind === "money" ? (Number(value) / 100).toFixed(2) : String(value);

/**
 * Titles and names are typed by people, in a shared space by other people. A spreadsheet runs text that
 * starts like a formula, so those get an apostrophe in front.
 */
function quoted(value: Cell): string {
  const text = String(value ?? "");
  const safe = /^\s*[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
