import { ArrowLeftRight } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { DashboardSection } from "@/components/dashboard-section";
import { EmptyState } from "@/components/empty-state";
import { ListSkeleton } from "@/components/list-skeleton";
import { Pagination } from "@/components/pagination";
import { ContributionList } from "@/features/goals/components/contribution-list";
import { GoalSummaryCard } from "@/features/goals/components/goal-summary-card";
import { SharedEntryList } from "@/features/goals/components/shared-entry-list";
import { SharedGoalActions } from "@/features/goals/components/shared-goal-actions";
import { getContributions, getSharedGoal, getSharedGoalHistory } from "@/features/goals/shared-data";
import { getPeople, requireSpace } from "@/features/spaces/data";
import { today } from "@/lib/dates";
import { pageNumber, recordId } from "@/lib/validation";

export const metadata: Metadata = { title: "Shared savings goal" };

export default function SharedGoalPage(props: PageProps<"/spaces/[id]/goals/[goalId]">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <SharedGoal {...props} />
    </Suspense>
  );
}

async function SharedGoal({ params, searchParams }: PageProps<"/spaces/[id]/goals/[goalId]">) {
  const space = await requireSpace(params);
  const id = recordId.safeParse((await params).goalId);
  if (!id.success) notFound();
  const page = pageNumber.parse((await searchParams).page);
  const [goal, { entries, total }, contributions, people] = await Promise.all([
    getSharedGoal(space.id, id.data),
    getSharedGoalHistory(id.data, page),
    getContributions(id.data),
    getPeople(space.id),
  ]);
  if (!goal) notFound();

  const goalsPath = `/spaces/${space.id}/goals`;
  return (
    <>
      <div className="space-y-2">
        <BackLink href={goalsPath}>All shared goals</BackLink>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <h2 className="min-w-0 text-xl font-semibold tracking-tight wrap-anywhere">{goal.name}</h2>
          <SharedGoalActions goal={goal} space={space} isGoalPage />
        </div>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <GoalSummaryCard goal={goal} today={today()} currency={space.currency} />
        <div className="space-y-5">
          {contributions.length > 0 && (
            <DashboardSection title="Contributions by member">
              <ContributionList contributions={contributions} people={people} currency={space.currency} />
            </DashboardSection>
          )}
          <DashboardSection title="Contribution history">
            {entries.length > 0 ? (
              <SharedEntryList entries={entries} people={people} space={space} />
            ) : (
              <EmptyState
                icon={ArrowLeftRight}
                title="No contributions yet"
                description="Deposits from anyone in the space show up here."
              />
            )}
          </DashboardSection>
          <Pagination page={page} total={total} pathname={`${goalsPath}/${goal.id}`} />
        </div>
      </div>
    </>
  );
}
