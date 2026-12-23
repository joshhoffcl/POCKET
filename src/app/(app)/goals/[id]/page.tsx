import { ArrowLeftRight } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { DashboardSection } from "@/components/dashboard-section";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { ListSkeleton } from "@/components/list-skeleton";
import { Pagination } from "@/components/pagination";
import { GoalActions } from "@/features/goals/components/goal-actions";
import { GoalEntryList } from "@/features/goals/components/goal-entry-list";
import { GoalSummaryCard } from "@/features/goals/components/goal-summary-card";
import { SavingsReminderSection } from "@/features/goals/components/savings-reminder";
import { getGoal, getGoalHistory, getSavingsReminder } from "@/features/goals/data";
import { today } from "@/lib/dates";
import { pageNumber, recordId } from "@/lib/validation";

export const metadata: Metadata = { title: "Savings goal" };

export default function GoalPage(props: PageProps<"/goals/[id]">) {
  return (
    <div className="space-y-5">
      <BackLink href="/goals">Savings goals</BackLink>
      <Suspense fallback={<ListSkeleton />}>
        <GoalDetails {...props} />
      </Suspense>
    </div>
  );
}

async function GoalDetails({ params, searchParams }: PageProps<"/goals/[id]">) {
  const id = recordId.safeParse((await params).id);
  if (!id.success) notFound();
  const page = pageNumber.parse((await searchParams).page);
  const [goal, { entries, total }, reminder] = await Promise.all([
    getGoal(id.data),
    getGoalHistory({ goal: id.data, type: "", from: "", to: "", page }),
    getSavingsReminder(id.data),
  ]);
  if (!goal) notFound();

  return (
    <>
      <PageHeader title={goal.name} action={<GoalActions goal={goal} isGoalPage />} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="space-y-5">
          <GoalSummaryCard goal={goal} today={today()} />
          {goal.status === "active" && <SavingsReminderSection goalId={goal.id} reminder={reminder} />}
        </div>
        <div className="space-y-5">
          <DashboardSection title="Contribution history">
            {entries.length > 0 ? (
              <GoalEntryList entries={entries} />
            ) : (
              <EmptyState
                icon={ArrowLeftRight}
                title="No contributions yet"
                description="Record a deposit to start filling this goal."
              />
            )}
          </DashboardSection>
          <Pagination page={page} total={total} pathname={`/goals/${goal.id}`} />
        </div>
      </div>
    </>
  );
}
