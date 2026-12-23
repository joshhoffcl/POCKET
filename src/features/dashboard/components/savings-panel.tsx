import { formatPeso } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { SavingsShare } from "../get-dashboard";

const splitColors = ["bg-split-1", "bg-split-2", "bg-split-3", "bg-split-4"];

export function SavingsPanel({
  total,
  largest,
  goalCount,
  className,
}: {
  /** Integer centavos in every goal that isn't archived. */
  total: number;
  /** Up to four goals, largest first. */
  largest: SavingsShare[];
  goalCount: number;
  className?: string;
}) {
  return (
    <section
      aria-labelledby="tracked-savings"
      className={cn(
        "flex flex-col justify-between gap-8 rounded-2xl bg-feature p-5 text-feature-foreground sm:p-6",
        className,
      )}
    >
      <div>
        <h2 id="tracked-savings" className="text-sm font-medium">
          Total tracked savings
        </h2>
        <p className="mt-1 text-4xl font-semibold tracking-tight wrap-anywhere sm:text-5xl">{formatPeso(total)}</p>
        <p className="mt-2 text-sm text-feature-muted">
          Added up from what you’ve recorded in your goals, not verified with a bank.
        </p>
      </div>
      {largest.length > 0 ? (
        <SavingsSplit shares={withOthers(largest, goalCount, total)} />
      ) : (
        <p className="max-w-sm text-sm">Nothing saved yet. Add money to a goal and it will count here.</p>
      )}
    </section>
  );
}

/** When there are more goals than steps in the bar, the last step stands for the rest. */
function withOthers(largest: SavingsShare[], goalCount: number, total: number): SavingsShare[] {
  if (goalCount <= splitColors.length) return largest;
  const shown = largest.slice(0, splitColors.length - 1);
  const rest = total - shown.reduce((sum, goal) => sum + goal.balance, 0);
  return [...shown, { id: "others", name: `${goalCount - shown.length} other goals`, balance: rest }];
}

function SavingsSplit({ shares }: { shares: SavingsShare[] }) {
  return (
    <div>
      <div aria-hidden="true" className="flex h-2 gap-0.5 overflow-hidden rounded-full">
        {shares.map((share, index) => (
          <div key={share.id} className={splitColors[index]} style={{ flexGrow: share.balance, flexBasis: 0 }} />
        ))}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        {shares.map((share, index) => (
          <div key={share.id}>
            <dt className="flex items-baseline gap-2 text-sm text-feature-muted">
              <span
                aria-hidden="true"
                className={cn("size-2 shrink-0 -translate-y-px rounded-full", splitColors[index])}
              />
              <span className="min-w-0 wrap-anywhere">{share.name}</span>
            </dt>
            <dd className="mt-0.5 text-sm font-medium tabular-nums wrap-anywhere">{formatPeso(share.balance)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
