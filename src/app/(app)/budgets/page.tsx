import { Gauge, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { ListSkeleton } from "@/components/list-skeleton";
import { Pagination } from "@/components/pagination";
import { buttonVariants } from "@/components/ui/button";
import { BudgetActions } from "@/features/budgets/components/budget-actions";
import { BudgetCard } from "@/features/budgets/components/budget-card";
import { BudgetFilterForm } from "@/features/budgets/components/budget-filter-form";
import { NewBudgetButton } from "@/features/budgets/components/new-budget-button";
import { getBudgets } from "@/features/budgets/data";
import { budgetFilterSchema } from "@/features/budgets/schemas";
import { getCategories } from "@/features/transactions/data";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Budgets" };

export default function BudgetsPage({ searchParams }: PageProps<"/budgets">) {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Budgets"
        description="Set a monthly limit for a category and see what’s left."
        action={
          <Suspense fallback={<NewBudgetButton />}>
            <NewBudget />
          </Suspense>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <Budgets searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewBudget() {
  return <NewBudgetButton categories={await getCategories()} />;
}

const views = {
  current: {
    label: "Current",
    empty: { title: "No budgets this month", description: "Set a limit for a category to see what’s left to spend." },
  },
  upcoming: {
    label: "Upcoming",
    empty: { title: "Nothing set up ahead", description: "Budgets that start on a later day wait here." },
  },
  past: { label: "Past", empty: { title: "No past budgets yet", description: "Budgets move here after their last day." } },
  archived: {
    label: "Archived",
    empty: { title: "No archived budgets", description: "Budgets you archive are kept here." },
  },
};

async function Budgets({ searchParams }: Pick<PageProps<"/budgets">, "searchParams">) {
  const { page, ...filters } = budgetFilterSchema.parse(await searchParams);
  const [{ budgets, total }, categories] = await Promise.all([getBudgets({ ...filters, page }), getCategories()]);
  const view = views[filters.status];
  return (
    <>
      <BudgetFilterForm filters={filters} />
      <section aria-labelledby="budget-results">
        <h2 id="budget-results" className="sr-only">
          {view.label} budgets
        </h2>
        {budgets.length > 0 ? (
          <ul className="grid gap-4 lg:grid-cols-2">
            {budgets.map((budget) => (
              <BudgetCard
                key={budget.id}
                budget={budget}
                actions={<BudgetActions budget={budget} categories={categories} />}
              />
            ))}
          </ul>
        ) : (
          <div className="rounded-2xl bg-card">
            {filters.q || page > 1 ? (
              <EmptyState icon={SearchX} title="No budgets match" description="Try a different name, or clear the search.">
                <Link href="/budgets" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
                  Clear filters
                </Link>
              </EmptyState>
            ) : (
              <EmptyState icon={Gauge} {...view.empty} />
            )}
          </div>
        )}
      </section>
      <Pagination page={page} total={total} pathname="/budgets" params={filters} />
    </>
  );
}
