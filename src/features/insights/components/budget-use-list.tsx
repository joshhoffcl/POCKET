import { BudgetProgress } from "@/features/budgets/components/budget-progress";
import type { Currency } from "@/lib/money";
import { type BudgetUse, budgetUseLabels, type CategoryBudget } from "../budgets";

/** Spending against budgets by category, those that need attention first. */
export function BudgetUseList({ categories, currency }: { categories: CategoryBudget[]; currency?: Currency }) {
  return (
    <div className="space-y-7">
      {(Object.keys(budgetUseLabels) as BudgetUse[]).map((use) => {
        const group = categories.filter((category) => category.use === use);
        return (
          group.length > 0 && (
            <section key={use} aria-label={budgetUseLabels[use]}>
              <p className="mb-3 text-[0.8125rem] font-medium text-muted-foreground">
                {budgetUseLabels[use]} ({group.length})
              </p>
              <ul className="space-y-5">
                {group.map(({ id, name, amount, spent, count, overCount }) => (
                  <li key={id}>
                    <BudgetProgress label={name} spent={spent} limit={amount} currency={currency} />
                    {count > 1 && (
                      <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">
                        {count} budgets, {overCount === 0 ? "none" : overCount} exceeded
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )
        );
      })}
    </div>
  );
}
