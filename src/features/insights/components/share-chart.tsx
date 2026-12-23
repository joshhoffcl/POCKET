"use client";

import { Pie, PieChart, Sector, Tooltip } from "recharts";
import { type Currency, formatMoney } from "@/lib/money";

export type Share = { name: string; amount: number; share: string };

/** A donut of up to six parts, largest first. The list beside it names them, so this is decoration to screen readers. */
export function ShareChart({ parts, total, currency }: { parts: Share[]; total: string; currency: Currency }) {
  return (
    <div className="relative mx-auto size-48 shrink-0">
      <PieChart responsive className="size-full" accessibilityLayer={false} aria-hidden="true">
        <Tooltip
          isAnimationActive={false}
          wrapperClassName="z-10"
          content={({ active, payload }) => {
            const part = active ? (payload[0]?.payload as Share | undefined) : undefined;
            return part ? (
              <p className="rounded-xl border bg-popover px-3.5 py-2.5 text-[0.8125rem] whitespace-nowrap text-popover-foreground shadow-md">
                <span className="font-semibold">{part.name}</span>
                <br />
                {formatMoney(part.amount, currency)} · {part.share}
              </p>
            ) : null;
          }}
        />
        <Pie
          data={parts}
          dataKey="amount"
          nameKey="name"
          innerRadius="68%"
          outerRadius="100%"
          startAngle={90}
          endAngle={-270}
          stroke="var(--card)"
          strokeWidth={2}
          isAnimationActive={false}
          rootTabIndex={-1}
          shape={({ index = 0, ...sector }) => <Sector {...sector} fill={`var(--share-${index + 1})`} />}
        />
      </PieChart>
      <p className="pointer-events-none absolute inset-0 grid place-content-center text-center">
        <span className="text-[0.8125rem] text-muted-foreground">Total</span>
        <span className="font-semibold tracking-tight tabular-nums">{total}</span>
      </p>
    </div>
  );
}
