"use client";

import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";
import { type Currency, formatMoney, formatMoneyCompact } from "@/lib/money";

export type Series = { key: string; label: string };
/** `name` in full, `axis` for the little room below the chart, and one amount per series in centavos. */
export type ChartRow = { name: string; axis: string; amounts: Record<string, number> };

export const seriesColors = ["var(--chart-1)", "var(--chart-2)"];

/** Bars side by side, or lines. `MoneyChart` adds the legend and the table. */
export function ChartPlot({
  kind,
  rows,
  series,
  currency,
  label,
}: {
  kind: "bars" | "line";
  rows: ChartRow[];
  series: Series[];
  currency: Currency;
  label: string;
}) {
  return (
    <ComposedChart
      responsive
      data={rows}
      aria-label={label}
      margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
      barCategoryGap="20%"
      barGap={2}
      className="h-64 w-full"
    >
      <CartesianGrid vertical={false} stroke="var(--border)" />
      <XAxis
        dataKey="axis"
        padding={kind === "line" ? { left: 8, right: 8 } : undefined}
        tickLine={false}
        axisLine={false}
        minTickGap={6}
        interval="equidistantPreserveStart"
        tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
      />
      <YAxis
        width="auto"
        tickCount={5}
        tickLine={false}
        axisLine={false}
        tickFormatter={(amount: number) => formatMoneyCompact(amount, currency)}
        tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
      />
      <ReferenceLine y={0} stroke="var(--input)" />
      <Tooltip
        cursor={{ fill: "var(--accent)", opacity: 0.6 }}
        isAnimationActive={false}
        content={({ active, payload }) => {
          const row = active ? (payload[0]?.payload as ChartRow | undefined) : undefined;
          return row ? <ChartTip row={row} series={series} currency={currency} /> : null;
        }}
      />
      {series.map(({ key, label: name }, index) =>
        kind === "bars" ? (
          <Bar
            key={key}
            name={name}
            dataKey={(row: ChartRow) => row.amounts[key]}
            fill={seriesColors[index]}
            radius={[4, 4, 0, 0]}
            maxBarSize={36}
            isAnimationActive={false}
          />
        ) : (
          <Line
            key={key}
            name={name}
            dataKey={(row: ChartRow) => row.amounts[key]}
            stroke={seriesColors[index]}
            strokeWidth={2}
            dot={{ r: 3, fill: seriesColors[index], strokeWidth: 0 }}
            activeDot={{ r: 5, stroke: "var(--card)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        ),
      )}
    </ComposedChart>
  );
}

export function ChartTip({ row, series, currency }: { row: ChartRow; series: Series[]; currency: Currency }) {
  return (
    <div className="rounded-xl border bg-popover px-3.5 py-2.5 text-[0.8125rem] text-popover-foreground shadow-md">
      <p className="font-semibold">{row.name}</p>
      <dl className="mt-1 grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5">
        {series.map(({ key, label }) => (
          <div key={key} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right font-medium tabular-nums">{formatMoney(row.amounts[key], currency)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
