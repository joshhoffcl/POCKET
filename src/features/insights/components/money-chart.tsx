import type { Currency } from "@/lib/money";
import { type Bucket, bucketLabel } from "../period";
import { ChartPlot, type Series } from "./chart-plot";
import { ChartTable, Legend } from "./chart-parts";

const headings: Record<Bucket, string> = { day: "Day", month: "Month", year: "Year" };

/** Amounts over time: a chart, its legend and the same figures as a table. */
export function MoneyChart<Key extends string>({
  kind = "bars",
  label,
  points,
  series,
  tableOnly = [],
  bucket,
  currency = "PHP",
}: {
  kind?: "bars" | "line";
  label: string;
  points: ({ starts_on: string } & Record<Key, number>)[];
  /** One or two. */
  series: (Series & { key: Key })[];
  /** Shown in the table but not drawn. */
  tableOnly?: (Series & { key: Key })[];
  bucket: Bucket;
  currency?: Currency;
}) {
  const rows = points.map((point) => ({
    name: bucketLabel(point.starts_on, bucket),
    axis: bucketLabel(point.starts_on, bucket, true),
    amounts: Object.fromEntries([...series, ...tableOnly].map(({ key }) => [key, point[key]])),
  }));
  return (
    <figure aria-label={label}>
      {series.length > 1 && <Legend series={series} />}
      <ChartPlot kind={kind} rows={rows} series={series} currency={currency} label={label} />
      <ChartTable
        label={label}
        heading={headings[bucket]}
        rows={rows}
        series={[...series, ...tableOnly]}
        currency={currency}
      />
    </figure>
  );
}
