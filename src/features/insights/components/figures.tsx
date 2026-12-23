import { ArrowDown, ArrowUp, Equal } from "lucide-react";
import type { ReactNode } from "react";
import { InfoTip } from "@/components/info-tip";
import { type Currency, describeChange, percentChange } from "@/lib/money";
import { type Metric, metrics } from "../definitions";

export type Figure = {
  metric: Metric;
  value: string;
  /** A line below: the change from the period before, or what the figure is made of. */
  detail?: ReactNode;
};

/** The headline figures of a page, each with its definition. */
export function Figures({ label = "Totals", figures }: { label?: string; figures: Figure[] }) {
  return (
    <section aria-label={label} className="rounded-2xl bg-card p-5 sm:p-6">
      <dl className="grid grid-cols-1 gap-x-6 gap-y-5 min-[22rem]:grid-cols-2 lg:grid-cols-4">
        {figures.map(({ metric, value, detail }) => (
          <div key={metric} className="min-w-0">
            <dt className="flex items-center gap-0.5 text-[0.8125rem] text-muted-foreground">
              {metrics[metric].label}
              <InfoTip about={metrics[metric].label}>{metrics[metric].definition}</InfoTip>
            </dt>
            <dd className="mt-0.5 text-lg font-semibold tracking-tight tabular-nums wrap-anywhere">{value}</dd>
            {detail && <dd className="mt-0.5 text-[0.8125rem] text-muted-foreground">{detail}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}

/** "↑ ₱1,200.00 more (+12%)". The arrow says up or down, never good or bad: that depends on the figure. */
export function Change({ current, previous, currency }: { current: number; previous: number; currency?: Currency }) {
  const Icon = current > previous ? ArrowUp : current < previous ? ArrowDown : Equal;
  const percent = percentChange(current, previous);
  return (
    <span className="tabular-nums">
      <Icon aria-hidden="true" className="mr-1 inline size-3.5 -translate-y-px" />
      {describeChange(current, previous, currency)}
      {percent !== null && ` (${percent > 0 ? "+" : "−"}${Math.abs(percent)}%)`}
    </span>
  );
}
