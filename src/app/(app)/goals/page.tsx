import { SearchX, Target } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { ListSkeleton } from "@/components/list-skeleton";
import { Pagination } from "@/components/pagination";
import { buttonVariants } from "@/components/ui/button";
import { GoalCard } from "@/features/goals/components/goal-card";
import { GoalFilterForm } from "@/features/goals/components/goal-filter-form";
import { NewGoalButton } from "@/features/goals/components/new-goal-button";
import { getGoals } from "@/features/goals/data";
import { goalFilterSchema } from "@/features/goals/schemas";
import { today } from "@/lib/dates";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Savings goals" };

export default function GoalsPage({ searchParams }: PageProps<"/goals">) {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Savings goals"
        description="Set a target, then add to it as you save."
        action={
          <div className="flex gap-2">
            <Link href="/goals/contributions" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
              All contributions
            </Link>
            <NewGoalButton />
          </div>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <Goals searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const empty = {
  active: { title: "No active goals", description: "Create a goal with a target, and your progress will show up here." },
  completed: { title: "No completed goals yet", description: "A goal moves here when its balance reaches the target." },
  archived: { title: "No archived goals", description: "Goals you archive are kept here with their history." },
};

async function Goals({ searchParams }: Pick<PageProps<"/goals">, "searchParams">) {
  const { page, ...filters } = goalFilterSchema.parse(await searchParams);
  const { goals, total } = await getGoals({ ...filters, page });
  const day = today();
  return (
    <>
      <GoalFilterForm filters={filters} />
      <section aria-labelledby="goal-results">
        <h2 id="goal-results" className="sr-only">
          {filters.status === "active" ? "Active" : filters.status === "completed" ? "Completed" : "Archived"} goals
        </h2>
        {goals.length > 0 ? (
          <ul className="grid gap-4 lg:grid-cols-2">
            {goals.map((goal) => (
              <GoalCard key={goal.id} goal={goal} today={day} />
            ))}
          </ul>
        ) : (
          <div className="rounded-2xl bg-card">
            {filters.q || page > 1 ? (
              <EmptyState icon={SearchX} title="No goals match" description="Try a different name, or clear the search.">
                <Link href="/goals" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
                  Clear filters
                </Link>
              </EmptyState>
            ) : (
              <EmptyState icon={Target} {...empty[filters.status]} />
            )}
          </div>
        )}
      </section>
      <Pagination page={page} total={total} pathname="/goals" params={filters} />
    </>
  );
}
