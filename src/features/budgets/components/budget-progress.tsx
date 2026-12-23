import { CircleAlert, TriangleAlert } from "lucide-react";
import { AmountProgress } from "@/components/amount-progress";
import { type Currency, formatMoney } from "@/lib/money";
import { budgetStatus } from "../status";

/** Spending against a limit. The only place the app uses colour: amber close to the limit, red past it. */
export function BudgetProgress({
  label,
  spent,
  limit,
  currency = "PHP",
}: {
  label: string;
  spent: number;
  limit: number;
  currency?: Currency;
}) {
  const status = budgetStatus({ spent, limit });
  const difference = formatMoney(Math.abs(limit - spent), currency);
  if (status === "over") {
    return (
      <AmountProgress label={label} amount={spent} target={limit} tone="destructive" currency={currency}>
        <span className="flex items-center gap-1 font-medium text-destructive">
          <CircleAlert aria-hidden="true" className="size-3.5" />
          {difference} over
        </span>
      </AmountProgress>
    );
  }
  if (status === "near-limit") {
    return (
      <AmountProgress label={label} amount={spent} target={limit} tone="warning" currency={currency}>
        <span className="flex items-center gap-1 font-medium text-warning-foreground">
          <TriangleAlert aria-hidden="true" className="size-3.5" />
          {difference} left
        </span>
      </AmountProgress>
    );
  }
  return (
    <AmountProgress label={label} amount={spent} target={limit} currency={currency}>
      <span>{difference} left</span>
    </AmountProgress>
  );
}
