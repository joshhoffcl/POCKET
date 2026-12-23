import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { AmountProgress } from "@/components/amount-progress";
import { DashboardSection } from "@/components/dashboard-section";
import { ListSkeleton } from "@/components/list-skeleton";
import { BudgetProgress } from "@/features/budgets/components/budget-progress";
import { getSharedBudgets } from "@/features/budgets/shared-data";
import { deadline } from "@/features/goals/components/goal-card";
import { getSharedGoals } from "@/features/goals/shared-data";
import { ActivityList } from "@/features/spaces/components/activity-list";
import { MemberList } from "@/features/spaces/components/member-list";
import { getActivity, getCoverUrl, getPeople, requireSpace } from "@/features/spaces/data";
import { today } from "@/lib/dates";
import { formatMoney, percentOf } from "@/lib/money";

export const metadata: Metadata = { title: "Shared Space" };

const SHOWN = 5;

export default function SpacePage({ params }: PageProps<"/spaces/[id]">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Overview params={params} />
    </Suspense>
  );
}

async function Overview({ params }: Pick<PageProps<"/spaces/[id]">, "params">) {
  const space = await requireSpace(params);
  const [people, { activity }, coverUrl, { goals }, { budgets }] = await Promise.all([
    getPeople(space.id),
    getActivity(space.id, 1),
    getCoverUrl(space),
    getSharedGoals(space.id, { status: "active", q: "", sort: "deadline", page: 1 }),
    // One page holds them all: a day has at most one budget per category.
    getSharedBudgets(space.id, { status: "current", q: "", sort: "used", page: 1 }),
  ]);
  const members = [...people.values()].filter((person) => person.status === "active");
  const day = today();
  const total = (key: "spent" | "amount") => budgets.reduce((sum, budget) => sum + budget[key], 0);
  const figures = [
    ["Saved together", formatMoney(space.saved, space.currency)],
    ["Active goals", String(space.active_goals)],
    ["Spent this month", formatMoney(space.spent_this_month, space.currency)],
    ["Spent in total", formatMoney(space.spent, space.currency)],
    ["Budgets used", budgets.length > 0 ? `${percentOf(total("spent"), total("amount"))}%` : "None set"],
    ["You owe", formatMoney(space.i_owe, space.currency)],
    ["Owed to you", formatMoney(space.owed_to_me, space.currency)],
  ];
  return (
    <>
      <section aria-label="Totals" className="rounded-2xl bg-card p-5 sm:p-6">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
          {figures.map(([term, value]) => (
            <div key={term}>
              <dt className="text-[0.8125rem] text-muted-foreground">{term}</dt>
              <dd className="mt-0.5 text-lg font-semibold tracking-tight tabular-nums wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      {(coverUrl || space.description) && (
        <section aria-label="About this space" className="overflow-hidden rounded-2xl bg-card">
          {coverUrl && (
            <Image
              src={coverUrl}
              alt=""
              width={1200}
              height={400}
              unoptimized
              className="aspect-3/1 max-h-64 w-full object-cover"
            />
          )}
          {space.description && (
            <p className="p-5 text-sm wrap-anywhere whitespace-pre-line text-muted-foreground sm:px-6">
              {space.description}
            </p>
          )}
        </section>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-5">
          {goals.length > 0 && (
            <DashboardSection title="Savings goals" href={`/spaces/${space.id}/goals`}>
              <ul className="space-y-6">
                {goals.slice(0, 3).map((goal) => (
                  <li key={goal.id}>
                    <AmountProgress
                      label={goal.name}
                      href={`/spaces/${space.id}/goals/${goal.id}`}
                      amount={goal.balance}
                      target={goal.target_amount}
                      currency={space.currency}
                    >
                      <span>{deadline(goal, day)}</span>
                    </AmountProgress>
                  </li>
                ))}
              </ul>
            </DashboardSection>
          )}
          {budgets.length > 0 && (
            <DashboardSection title="Budgets" href={`/spaces/${space.id}/budgets`}>
              <ul className="space-y-6">
                {budgets.slice(0, 3).map((budget) => (
                  <li key={budget.id}>
                    <BudgetProgress
                      label={budget.name}
                      spent={budget.spent}
                      limit={budget.amount}
                      currency={space.currency}
                    />
                  </li>
                ))}
              </ul>
            </DashboardSection>
          )}
          <DashboardSection title="Recent activity" href={`/spaces/${space.id}/activity`}>
            <ActivityList activity={activity.slice(0, SHOWN)} people={people} currency={space.currency} />
          </DashboardSection>
        </div>
        <DashboardSection title="Members" href={`/spaces/${space.id}/members`}>
          <MemberList people={members.slice(0, SHOWN)} />
        </DashboardSection>
      </div>
    </>
  );
}
