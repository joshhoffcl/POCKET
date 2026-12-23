import { Gauge } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { buttonVariants } from "@/components/ui/button";
import type { DashboardBudget } from "@/features/dashboard/get-dashboard";
import { cn } from "@/lib/utils";
import { BudgetProgress } from "./budget-progress";

/** The short list on the dashboard, without actions. */
export function BudgetList({ budgets }: { budgets: DashboardBudget[] }) {
  if (budgets.length === 0) {
    return (
      <EmptyState
        icon={Gauge}
        title="No current budgets"
        description="Set a monthly limit for a category to see what’s left to spend."
      >
        <Link href="/budgets" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
          Set a budget
        </Link>
      </EmptyState>
    );
  }
  return (
    <ul className="grid grid-cols-1 gap-x-10 gap-y-6 xl:grid-cols-2">
      {budgets.map((budget) => (
        <li key={budget.id}>
          <BudgetProgress label={budget.name} spent={budget.spent} limit={budget.amount} />
        </li>
      ))}
    </ul>
  );
}
