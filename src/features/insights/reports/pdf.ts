import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";
import { formatDateRange, formatDateTime } from "@/lib/dates";
import { formatMoneyCompact } from "@/lib/money";
import { type Cell, type Column, formatCell, type Kind, type Report, type Section } from "./model";

const ink = "#171717";
const muted = "#5c5c5c";
const line = "#dedede";
const bars = ["#171717", "#8c8c8c"];
const margin = 48;
const footerSpace = 60;
const gap = 10;

// fontkit also takes a list of features to switch off, which pdfkit's types don't know. Joined letters such
// as "fl" are off: many readers can't find or copy them. Figures all get the same width.
const features = { liga: false, tnum: true } as unknown as PDFKit.Mixins.OpenTypeFeatures[];

// The app's own typeface, because the fonts built into PDF have no peso sign.
// `outputFileTracingIncludes` in next.config.ts ships the files with the export route.
const fontFile = (name: string) => readFile(path.join(process.cwd(), "src/features/insights/reports/fonts", name));
let fonts: Promise<[Buffer, Buffer]> | undefined;

export async function reportToPdf(report: Report): Promise<Uint8Array<ArrayBuffer>> {
  const [regular, semibold] = await (fonts ??= Promise.all([
    fontFile("Geist-Regular.ttf"),
    fontFile("Geist-SemiBold.ttf"),
  ]));
  const period = clean(formatDateRange(report.period.from, report.period.to));
  const doc = new PDFDocument({
    size: "A4",
    margins: { top: margin, left: margin, right: margin, bottom: footerSpace },
    bufferPages: true,
    lang: "en-PH",
    displayTitle: true,
    info: { Title: `${report.title}, ${period}`, Author: "POCKET", Creator: "POCKET" },
    font: regular as unknown as string,
  });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  doc.registerFont("regular", regular).registerFont("semibold", semibold);

  const left = margin;
  const width = doc.page.width - margin * 2;
  const bottom = () => doc.page.height - footerSpace;
  const makeRoom = (height: number) => {
    if (doc.y + height > bottom()) doc.addPage();
  };
  const write = (value: string, size: number, { font = "regular", color = ink, x = left, y = doc.y, ...options }: Partial<{ font: string; color: string; x: number; y: number }> & PDFKit.Mixins.TextOptions = {}) =>
    doc.font(font).fontSize(size).fillColor(color).text(clean(value), x, y, { width, features, ...options });

  // Heading
  doc.save().translate(left, margin).scale(0.75);
  doc.roundedRect(0, 0, 32, 32, 9).fill(ink);
  doc.path("M8 9h16v7.5a8 8 0 0 1-16 0Z").fill("#fafafa");
  doc.path("M8 12.5c4 3 12 3 16 0").lineWidth(2).stroke(ink);
  doc.restore();
  write("POCKET", 12, { font: "semibold", x: left + 32, y: margin + 5 });
  write(`Generated ${formatDateTime(report.generatedAt)}`, 8.5, { color: muted, y: margin + 7, align: "right" });
  write(report.title, 20, { font: "semibold", y: margin + 44 });
  write(`${report.subject} · ${period} · ${report.currency}`, 10, { color: muted, y: doc.y + 2 });
  doc.y += 16;

  // Summary
  const columnWidth = width / 3;
  for (let start = 0; start < report.metrics.length; start += 3) {
    makeRoom(40);
    const top = doc.y;
    report.metrics.slice(start, start + 3).forEach(({ label, value, kind }, index) => {
      const place = { x: left + index * columnWidth, width: columnWidth - gap };
      write(label, 8.5, { ...place, color: muted, y: top });
      write(formatCell(value, kind, report.currency), 13, { ...place, font: "semibold", y: top + 12 });
    });
    doc.y = top + 40;
  }

  for (const section of report.sections) writeSection(section);

  // Definitions
  makeRoom(80);
  doc.y += 16;
  write("What the figures mean", 12, { font: "semibold" });
  doc.y += 4;
  for (const { label, definition } of report.metrics) {
    doc.font("regular").fontSize(8.5);
    makeRoom(doc.heightOfString(`${label}  ${definition}`, { width, features }) + 6);
    write(`${label}: `, 8.5, { font: "semibold", continued: true });
    doc.font("regular").fillColor(muted).text(clean(definition), { width, features });
    doc.y += 4;
  }

  // Page numbers, now that there is a last page
  const { count } = doc.bufferedPageRange();
  for (let page = 0; page < count; page++) {
    doc.switchToPage(page);
    // Text this low would otherwise start a new page.
    doc.page.margins.bottom = 0;
    const y = doc.page.height - 36;
    write(`${report.title}, ${period}`, 8, { color: muted, y, lineBreak: false });
    write(`Page ${page + 1} of ${count}`, 8, { color: muted, y, align: "right", lineBreak: false });
  }
  doc.end();
  return new Uint8Array(await finished);

  function writeSection({ title, note, columns, rows, total, rowCount, isTimeline }: Section) {
    // A heading never stays behind at the end of a page, and a short table stays in one piece.
    const hasChart = isTimeline && rows.length > 1 && rows.some((row) => row.slice(1, 3).some((value) => Number(value) > 0));
    makeRoom((hasChart ? 190 : 60) + 20 * Math.min(rows.length, 8));
    doc.y += 16;
    write(title, 12, { font: "semibold" });
    if (note) write(note, 8.5, { color: muted, y: doc.y + 1 });
    doc.y += 6;
    if (rows.length === 0) {
      write("Nothing to show.", 9, { color: muted });
      return;
    }
    if (hasChart) writeChart(columns, rows);
    writeTable(columns, rows, total);
    if (rowCount !== undefined && rowCount > rows.length) {
      doc.y += 4;
      write(
        `The latest ${rows.length.toLocaleString("en-PH")} of ${rowCount.toLocaleString("en-PH")}. The CSV of this report has all of them.`,
        8.5,
        { color: muted },
      );
    }
  }

  function writeChart(columns: Column[], rows: Cell[][]) {
    const height = 96;
    const axis = 44;
    const top = doc.y + 18;
    const series = [1, 2];
    series.forEach((column, index) => {
      doc.rect(left + axis + index * 90, doc.y + 1, 7, 7).fill(bars[index]);
      write(columns[column].label, 8, { color: muted, x: left + axis + 11 + index * 90, y: doc.y, width: 75, lineBreak: false });
      doc.y = top - 18;
    });
    const highest = niceCeiling(Math.max(...rows.flatMap((row) => series.map((column) => Number(row[column])))));
    for (const part of [0, 0.5, 1]) {
      const y = top + height * (1 - part);
      doc.moveTo(left + axis, y).lineTo(left + width, y).lineWidth(0.5).stroke(line);
      write(formatMoneyCompact(highest * part, report.currency), 7, { color: muted, y: y - 4, width: axis - 6, align: "right", lineBreak: false });
    }
    const slot = (width - axis) / rows.length;
    const barWidth = Math.min(slot * 0.36, 16);
    const everyLabel = Math.ceil(34 / slot);
    rows.forEach((row, place) => {
      const middle = left + axis + slot * (place + 0.5);
      series.forEach((column, index) => {
        const size = (Number(row[column]) / highest) * height;
        if (size > 0) doc.rect(middle + (index === 0 ? -barWidth - 0.5 : 0.5), top + height - size, barWidth, size).fill(bars[index]);
      });
      if (place % everyLabel === 0) {
        write(String(row[0]), 7, { color: muted, x: middle - 30, y: top + height + 4, width: 60, align: "center", lineBreak: false });
      }
    });
    doc.y = top + height + 22;
  }

  function writeTable(columns: Column[], rows: Cell[][], total?: Cell[]) {
    const size = 8.5;
    const cells = (row: Cell[]) => row.map((value, index) => clean(formatCell(value, columns[index].kind, report.currency)));
    const body = rows.map(cells);
    const sum = total && cells(total);
    // Numbers and dates get the room they need. Text shares what is left.
    doc.font("semibold").fontSize(size);
    const needs = columns.map(({ kind, label }, index) =>
      kind === "text"
        ? 0
        : Math.max(...[label, ...body.map((row) => row[index]), sum?.[index] ?? ""].map((value) => doc.widthOfString(value, { features }))) + 1,
    );
    const texts = needs.filter((need) => need === 0).length;
    const room = width - needs.reduce((all, need) => all + need, 0) - gap * (columns.length - 1);
    const widths = needs.map((need) => need || Math.max(room / texts, 40));
    const starts = widths.map((_, index) => left + widths.slice(0, index).reduce((all, one) => all + one + gap, 0));

    const writeRow = (row: string[], font: string, color: string) => {
      const options = (index: number) => ({ width: widths[index], align: alignment(columns[index].kind), features });
      doc.font(font).fontSize(size);
      const height = Math.max(...row.map((value, index) => doc.heightOfString(value || " ", options(index)))) + 8;
      if (doc.y + height > bottom()) {
        doc.addPage();
        if (row !== labels) writeRow(labels, "regular", muted);
      }
      const top = doc.y;
      row.forEach((value, index) => write(value, size, { ...options(index), font, color, x: starts[index], y: top + 4 }));
      doc.y = top + height;
      doc.moveTo(left, doc.y).lineTo(left + width, doc.y).lineWidth(0.5).stroke(line);
    };
    const labels = columns.map(({ label }) => label);
    writeRow(labels, "regular", muted);
    for (const row of body) writeRow(row, "regular", ink);
    if (sum) writeRow(sum, "semibold", ink);
  }
}

const alignment = (kind: Kind): "left" | "right" => (kind === "text" || kind === "date" ? "left" : "right");

/** Line breaks and the thin spaces that Intl writes become plain spaces. */
const clean = (value: string) => value.replace(/\s+/g, " ");

/** The next round amount, for the top of the axis. */
function niceCeiling(value: number): number {
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((step) => step * power).find((step) => step >= value) ?? value;
}
