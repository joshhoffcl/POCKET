import Image from "next/image";
import { AmountProgress } from "@/components/amount-progress";
import { formatDate } from "@/lib/dates";
import { type Currency, formatMoney } from "@/lib/money";
import { goalCategories } from "../schemas";
import type { GoalWithCover } from "../types";
import { deadline } from "./goal-card";

const statusLabels = { active: "Active", completed: "Completed", archived: "Archived" };

/** Balance, progress and facts, on the page of one goal. */
export function GoalSummaryCard({
  goal,
  today,
  currency = "PHP",
}: {
  goal: GoalWithCover;
  today: string;
  currency?: Currency;
}) {
  const facts = [
    ["Status", statusLabels[goal.status]],
    ["Left to save", formatMoney(goal.remaining, currency)],
    ["Target date", deadline(goal, today)],
    ["Category", goalCategories[goal.category]],
    ["Started", formatDate(goal.created_at)],
  ];
  return (
    <section aria-label="Goal summary" className="overflow-hidden rounded-2xl bg-card">
      {goal.coverUrl && (
        <Image
          src={goal.coverUrl}
          alt=""
          width={1200}
          height={400}
          unoptimized
          className="aspect-3/1 w-full object-cover"
        />
      )}
      <div className="space-y-5 p-5 sm:p-6">
        <div>
          <h2 className="text-sm text-muted-foreground">Saved so far</h2>
          <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums wrap-anywhere">
            {formatMoney(goal.balance, currency)}
          </p>
        </div>
        <AmountProgress label="Progress" amount={goal.balance} target={goal.target_amount} currency={currency} />
        {goal.description && (
          <p className="text-sm wrap-anywhere whitespace-pre-line text-muted-foreground">{goal.description}</p>
        )}
        <dl className="divide-y border-t text-sm">
          {facts.map(([term, value]) => (
            <div key={term} className="flex justify-between gap-4 py-2.5 last:pb-0">
              <dt className="text-muted-foreground">{term}</dt>
              <dd className="text-right font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
