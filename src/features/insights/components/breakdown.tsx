import Link from "next/link";
import { type Currency, formatMoney, formatMoneyCompact } from "@/lib/money";
import { cn } from "@/lib/utils";
import { Change } from "./figures";
import { ShareChart } from "./share-chart";

export type Part = {
  id: string;
  name: string;
  amount: number;
  /** In the period before. */
  previous?: number;
  /** Where the details are. */
  href?: string;
};

const swatches = ["bg-share-1", "bg-share-2", "bg-share-3", "bg-share-4", "bg-share-5", "bg-share-6"];

/** What a total is made of: a donut of the largest parts, and a list with every one of them. */
export function Breakdown({ parts, label, currency = "PHP" }: { parts: Part[]; label: string; currency?: Currency }) {
  const shown = parts.filter(({ amount }) => amount > 0);
  const total = shown.reduce((sum, { amount }) => sum + amount, 0);
  // Six steps of grey can be told apart, so everything after the fifth shares the last one.
  const isGrouped = shown.length > swatches.length;
  const charted = isGrouped ? shown.slice(0, 5) : shown;
  const rest = total - charted.reduce((sum, { amount }) => sum + amount, 0);
  const slices = isGrouped ? [...charted, { name: `${shown.length - 5} others`, amount: rest }] : charted;
  return (
    <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
      <ShareChart
        parts={slices.map(({ name, amount }) => ({ name, amount, share: share(amount, total) }))}
        total={total >= 100_000_000 ? formatMoneyCompact(total, currency) : formatMoney(total, currency)}
        currency={currency}
      />
      <ul aria-label={label} className="min-w-0 flex-1 divide-y">
        {shown.map(({ id, name, amount, previous, href }, index) => (
          <li key={id} className="flex items-baseline gap-3 py-2.5 first:pt-0 last:pb-0">
            <span
              aria-hidden="true"
              className={cn("size-2.5 shrink-0 translate-y-px rounded-sm", swatches[Math.min(index, 5)])}
            />
            <div className="min-w-0 flex-1 text-sm">
              <div className="flex items-baseline justify-between gap-3">
                {href ? (
                  <Link href={href} className="-my-3 py-3 font-medium wrap-anywhere underline-offset-4 hover:underline">
                    {name}
                  </Link>
                ) : (
                  <span className="font-medium wrap-anywhere">{name}</span>
                )}
                <span className="shrink-0 font-medium tabular-nums">{formatMoney(amount, currency)}</span>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[0.8125rem] text-muted-foreground">
                <span>{share(amount, total)}</span>
                {previous !== undefined && <Change current={amount} previous={previous} currency={currency} />}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function share(amount: number, total: number): string {
  const percent = Math.round((amount * 100) / total);
  return percent === 0 ? "Under 1%" : `${percent}%`;
}
