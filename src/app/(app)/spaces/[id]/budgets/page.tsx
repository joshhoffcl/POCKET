import { Gauge, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { ListSkeleton } from "@/components/list-skeleton";
import { Pagination } from "@/components/pagination";
import { buttonVariants } from "@/components/ui/button";
import { BudgetActions } from "@/features/budgets/components/budget-actions";
import { BudgetCard } from "@/features/budgets/components/budget-card";
import { BudgetFilterForm } from "@/features/budgets/components/budget-filter-form";
import { NewBudgetButton } from "@/features/budgets/components/new-budget-button";
import { getSharedBudgets } from "@/features/budgets/shared-data";
import { budgetFilterSchema } from "@/features/budgets/schemas";
import { getPeople, requireSpace } from "@/features/spaces/data";
import { nameOf } from "@/features/spaces/people";
import { permissions } from "@/features/spaces/permissions";
import { getCategories } from "@/features/transactions/data";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Shared budgets" };

export default function SharedBudgetsPage(props: PageProps<"/spaces/[id]/budgets">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <SharedBudgets {...props} />
    </Suspense>
  );
}

async function SharedBudgets({ params, searchParams }: PageProps<"/spaces/[id]/budgets">) {
  const space = await requireSpace(params);
  const { page, ...filters } = budgetFilterSchema.parse(await searchParams);
  const [{ budgets, total }, people, categories] = await Promise.all([
    getSharedBudgets(space.id, { ...filters, page }),
    getPeople(space.id),
    getCategories(),
  ]);
  const { canManage } = permissions(space);
  const pathname = `/spaces/${space.id}/budgets`;

  const empty = {
    current: {
      title: "No current budgets",
      description: canManage
        ? "Set a limit for a category. Every shared expense in it counts toward the limit."
        : "The owner or an admin can set a limit for what the space spends on a category.",
    },
    upcoming: { title: "Nothing set up ahead", description: "Budgets that start on a later day wait here." },
    past: { title: "No past budgets yet", description: "Budgets move here after their last day." },
    archived: { title: "No archived budgets", description: "Archived budgets are kept here with what was spent." },
  };
  return (
    <>
      <div className="flex min-h-11 items-center justify-between gap-4">
        <h2 className="text-lg font-semibold">Budgets</h2>
        {canManage && <NewBudgetButton categories={categories} space={space} />}
      </div>
      <BudgetFilterForm filters={filters} />
      <section aria-label="Budgets">
        {budgets.length > 0 ? (
          <ul className="grid gap-4 lg:grid-cols-2">
            {budgets.map((budget) => (
              <BudgetCard
                key={budget.id}
                budget={budget}
                expensesPath={`/spaces/${space.id}/transactions`}
                currency={space.currency}
                actions={canManage && <BudgetActions budget={budget} categories={categories} space={space} />}
              >
                {budget.spender_ids.length > 0 && (
                  <p className="text-[0.8125rem] text-muted-foreground">
                    Paid by{" "}
                    {listOf.format(
                      budget.spender_ids.map((id) => nameOf(people, id)).map((name) => (name === "You" ? "you" : name)),
                    )}
                  </p>
                )}
              </BudgetCard>
            ))}
          </ul>
        ) : (
          <div className="rounded-2xl bg-card">
            {filters.q || page > 1 ? (
              <EmptyState icon={SearchX} title="No budgets match" description="Try a different name, or clear the search.">
                <Link href={pathname} className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
                  Clear filters
                </Link>
              </EmptyState>
            ) : (
              <EmptyState icon={Gauge} {...empty[filters.status]} />
            )}
          </div>
        )}
      </section>
      <Pagination page={page} total={total} pathname={pathname} params={filters} />
    </>
  );
}

const listOf = new Intl.ListFormat("en", { type: "conjunction" });
