import { formatPeso } from "@/lib/money";
import type { MoneyPosition } from "../types";

/** How much is in pockets, and how much is still in neither a pocket nor a goal. */
export function MoneyPositionSummary({ position }: { position: MoneyPosition }) {
  const stats = [
    ["In your pockets", position.in_pockets],
    ["Not in a pocket or goal", position.unassigned],
  ] as const;
  return (
    <div>
      <dl className="flex flex-wrap gap-x-10 gap-y-3">
        {stats.map(([label, amount]) => (
          <div key={label}>
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-xl font-semibold tracking-tight tabular-nums">{formatPeso(amount)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-[0.8125rem] text-pretty text-muted-foreground">
        {position.unassigned < 0
          ? "You’ve set aside more than the income you’ve recorded. Add the missing income to bring this back above zero."
          : "Pockets are for planning. They organise the money you record here and don’t show a bank balance."}
      </p>
    </div>
  );
}
