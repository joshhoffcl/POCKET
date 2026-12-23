import Link from "next/link";
import type { ReactNode } from "react";
import { RoundIcon } from "@/components/item-icon";
import { categoryIcon } from "@/features/transactions/category-icon";
import { formatDateRange } from "@/lib/dates";
import type { Currency } from "@/lib/money";
import { budgetPeriods } from "../period";
import type { BudgetSummary } from "../types";
import { BudgetProgress } from "./budget-progress";

export function BudgetCard({
  budget,
  expensesPath = "/transactions",
  currency,
  actions,
  children,
}: {
  budget: BudgetSummary;
  /** The transactions page that lists what the budget measures. */
  expensesPath?: string;
  currency?: Currency;
  actions: ReactNode;
  /** Extra lines under the period. */
  children?: ReactNode;
}) {
  const expenses = new URLSearchParams({
    type: "expense",
    category: budget.category_id,
    from: budget.starts_on,
    to: budget.ends_on,
  });
  return (
    <li className="flex gap-4 rounded-2xl bg-card p-5">
      <RoundIcon icon={categoryIcon(budget.category_icon)} />
      <div className="min-w-0 flex-1">
        <BudgetProgress label={budget.name} spent={budget.spent} limit={budget.amount} currency={currency} />
        <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">
          {budget.category_name} · {budgetPeriods[budget.period]}, {formatDateRange(budget.starts_on, budget.ends_on)}
        </p>
        {children}
        <Link
          href={`${expensesPath}?${expenses}`}
          className="mt-1 inline-flex min-h-8 items-center text-[0.8125rem] font-medium underline-offset-4 hover:underline"
        >
          See expenses<span className="sr-only"> for {budget.name}</span>
        </Link>
      </div>
      <div className="-mt-3 -mr-3">{actions}</div>
    </li>
  );
}
