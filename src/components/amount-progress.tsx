import Link from "next/link";
import type { ReactNode } from "react";
import { Progress } from "@/components/ui/progress";
import { type Currency, formatMoney, percentOf } from "@/lib/money";
import { cn } from "@/lib/utils";

export const tones = {
  default: "**:data-[slot=progress-track]:bg-accent",
  warning:
    "**:data-[slot=progress-track]:bg-warning-muted **:data-[slot=progress-indicator]:bg-warning",
  destructive:
    "**:data-[slot=progress-track]:bg-destructive-muted **:data-[slot=progress-indicator]:bg-destructive",
};

/** One amount measured against another: a goal's target, a budget's limit. */
export function AmountProgress({
  label,
  href,
  amount,
  target,
  currency = "PHP",
  tone = "default",
  children,
}: {
  label: string;
  /** Makes the label a link to the full record. */
  href?: string;
  /** Integer centavos. */
  amount: number;
  /** Integer centavos. */
  target: number;
  currency?: Currency;
  tone?: keyof typeof tones;
  /** Supporting line under the bar. */
  children?: ReactNode;
}) {
  const percent = percentOf(amount, target);
  const summary = `${formatMoney(amount, currency)} of ${formatMoney(target, currency)}`;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4 text-sm">
        <h3 className="min-w-0 font-medium wrap-anywhere">
          {href ? (
            <Link href={href} className="py-3 underline-offset-4 hover:underline">
              {label}
            </Link>
          ) : (
            label
          )}
        </h3>
        <p className="tabular-nums">{percent}%</p>
      </div>
      <Progress
        value={Math.min(percent, 100)}
        aria-label={label}
        aria-valuetext={`${percent}%, ${summary}`}
        className={cn("my-2 **:data-[slot=progress-track]:h-1.5", tones[tone])}
      />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 text-[0.8125rem] text-muted-foreground tabular-nums">
        <span>{summary}</span>
        {children}
      </div>
    </div>
  );
}
