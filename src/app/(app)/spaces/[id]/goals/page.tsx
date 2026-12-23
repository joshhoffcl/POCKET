import { SearchX, Target } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { ListSkeleton } from "@/components/list-skeleton";
import { Pagination } from "@/components/pagination";
import { buttonVariants } from "@/components/ui/button";
import { GoalCard } from "@/features/goals/components/goal-card";
import { GoalFilterForm } from "@/features/goals/components/goal-filter-form";
import { NewGoalButton } from "@/features/goals/components/new-goal-button";
import { SharedGoalActions } from "@/features/goals/components/shared-goal-actions";
import { goalFilterSchema } from "@/features/goals/schemas";
import { getSharedGoals } from "@/features/goals/shared-data";
import { requireSpace } from "@/features/spaces/data";
import { permissions } from "@/features/spaces/permissions";
import { today } from "@/lib/dates";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Shared savings goals" };

export default function SharedGoalsPage(props: PageProps<"/spaces/[id]/goals">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <SharedGoals {...props} />
    </Suspense>
  );
}

async function SharedGoals({ params, searchParams }: PageProps<"/spaces/[id]/goals">) {
  const space = await requireSpace(params);
  const { page, ...filters } = goalFilterSchema.parse(await searchParams);
  const { goals, total } = await getSharedGoals(space.id, { ...filters, page });
  const { canManage } = permissions(space);
  const pathname = `/spaces/${space.id}/goals`;
  const day = today();

  const empty = {
    active: {
      title: "No active goals",
      description: canManage
        ? "Create a goal with a target. Everyone in the space can add to it, except viewers."
        : "The owner or an admin can create a goal for everyone to add to.",
    },
    completed: { title: "No completed goals yet", description: "A goal moves here when its balance reaches the target." },
    archived: { title: "No archived goals", description: "Archived goals are kept here with their history." },
  };
  return (
    <>
      <div className="flex min-h-11 items-center justify-between gap-4">
        <h2 className="text-lg font-semibold">Savings goals</h2>
        {canManage && <NewGoalButton space={space} />}
      </div>
      <GoalFilterForm filters={filters} />
      <section aria-label="Goals">
        {goals.length > 0 ? (
          <ul className="grid gap-4 lg:grid-cols-2">
            {goals.map((goal) => (
              <GoalCard
                key={goal.id}
                goal={goal}
                today={day}
                href={`${pathname}/${goal.id}`}
                currency={space.currency}
                actions={<SharedGoalActions goal={goal} space={space} />}
              />
            ))}
          </ul>
        ) : (
          <div className="rounded-2xl bg-card">
            {filters.q || page > 1 ? (
              <EmptyState icon={SearchX} title="No goals match" description="Try a different name, or clear the search.">
                <Link href={pathname} className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
                  Clear filters
                </Link>
              </EmptyState>
            ) : (
              <EmptyState icon={Target} {...empty[filters.status]} />
            )}
          </div>
        )}
      </section>
      <Pagination page={page} total={total} pathname={pathname} params={filters} />
    </>
  );
}
