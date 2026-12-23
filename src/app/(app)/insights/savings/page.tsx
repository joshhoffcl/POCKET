import { PiggyBank } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { DashboardSection } from "@/components/dashboard-section";
import { EmptyState } from "@/components/empty-state";
import { SelectField } from "@/components/form/select-field";
import { buttonVariants } from "@/components/ui/button";
import { Breakdown } from "@/features/insights/components/breakdown";
import { Change, Figures } from "@/features/insights/components/figures";
import { GoalForecast } from "@/features/insights/components/goal-forecast";
import { GoalsCompared } from "@/features/insights/components/goals-compared";
import { InsightsSkeleton } from "@/features/insights/components/insights-skeleton";
import { MoneyChart } from "@/features/insights/components/money-chart";
import { PeriodFilter } from "@/features/insights/components/period-filter";
import { RecentActivity } from "@/features/insights/components/recent-activity";
import { getSavings, readPeriod } from "@/features/insights/data";
import { goalCompletion } from "@/features/insights/goals";
import { formatDate, today } from "@/lib/dates";
import { formatPeso, percentOf } from "@/lib/money";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Savings insights" };

export default function SavingsPage({ searchParams }: PageProps<"/insights/savings">) {
  return (
    <Suspense fallback={<InsightsSkeleton />}>
      <SavingsInsights searchParams={searchParams} />
    </Suspense>
  );
}

async function SavingsInsights({ searchParams }: Pick<PageProps<"/insights/savings">, "searchParams">) {
  const [{ filters, period }, params] = await Promise.all([readPeriod(searchParams), searchParams]);
  const goalId = z.uuid().safeParse(params.goal).data;
  const all = await getSavings(period);
  // Row level security already hides other people's goals. An unknown one shows everything.
  const isOne = all.goals.some(({ id }) => id === goalId);
  const { current, previous, months, goals, recent } = isOne ? await getSavings(period, goalId) : all;

  if (all.goals.length === 0) {
    return (
      <div className="rounded-2xl bg-card">
        <EmptyState
          icon={PiggyBank}
          title="No savings goals yet"
          description="Create a goal and add money to it. Your progress over time shows up here."
        >
          <Link href="/goals" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
            Go to savings goals
          </Link>
        </EmptyState>
      </div>
    );
  }

  const net = current.contributions - current.withdrawals;
  const open = goals.filter(({ status }) => status !== "archived");
  const active = open.filter(({ status }) => status === "active");
  const contributed = goals.filter(({ contributions }) => contributions > 0).sort((a, b) => b.contributions - a.contributions);
  const { held, targets } = goalCompletion(open);
  const average = (totals: typeof current) =>
    totals.contribution_count > 0 ? Math.round(totals.contributions / totals.contribution_count) : 0;
  const hasHistory = months.some(({ balance, contributions }) => balance > 0 || contributions > 0);

  return (
    <>
      <PeriodFilter filters={filters} period={period}>
        <SelectField
          name="goal"
          label="Goal"
          hideLabel
          defaultValue={isOne ? goalId : ""}
          options={[
            { value: "", label: "All goals" },
            ...all.goals.map(({ id, name, status }) => ({
              value: id,
              label: status === "archived" ? `${name} (archived)` : name,
            })),
          ]}
        />
      </PeriodFilter>
      <Figures
        figures={[
          {
            metric: "contributions",
            value: formatPeso(current.contributions),
            detail: <Change current={current.contributions} previous={previous.contributions} />,
          },
          {
            metric: "withdrawals",
            value: formatPeso(current.withdrawals),
            detail: <Change current={current.withdrawals} previous={previous.withdrawals} />,
          },
          {
            metric: "netSavings",
            value: formatPeso(net),
            detail: <Change current={net} previous={previous.contributions - previous.withdrawals} />,
          },
          {
            metric: "averageContribution",
            value: current.contribution_count > 0 ? formatPeso(average(current)) : "–",
            detail: `${current.contribution_count} ${current.contribution_count === 1 ? "deposit" : "deposits"}`,
          },
          {
            metric: "totalSaved",
            value: formatPeso(months[months.length - 1].balance),
            detail: `On ${formatDate(period.to)}`,
          },
          {
            metric: "goalCompletion",
            value: targets > 0 ? `${percentOf(held, targets)}%` : "–",
            detail: targets > 0 ? `of ${formatPeso(targets)}` : "No open goals",
          },
          { metric: "activeGoals", value: String(active.length), detail: "Today" },
          { metric: "completedGoals", value: String(open.length - active.length), detail: "Today" },
        ]}
      />
      {hasHistory && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <DashboardSection title="Added and taken out">
            <MoneyChart
              label="Added to and taken out of goals by month"
              points={months}
              series={[
                { key: "contributions", label: "Added" },
                { key: "withdrawals", label: "Taken out" },
              ]}
              bucket="month"
            />
          </DashboardSection>
          <DashboardSection title="Held at the end of each month">
            <MoneyChart
              kind="line"
              label="Held in goals at the end of each month"
              points={months}
              series={[{ key: "balance", label: "Held in goals" }]}
              bucket="month"
            />
          </DashboardSection>
        </div>
      )}
      {active.length > 0 && (
        <DashboardSection title="When could you get there?">
          <GoalForecast key={active[0].id} goals={active} today={today()} />
        </DashboardSection>
      )}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {open.length > 0 && (
          <DashboardSection title={isOne ? "Progress" : "Goals compared"} className="self-start">
            <GoalsCompared goals={open} base="/goals" />
          </DashboardSection>
        )}
        <div className="space-y-4">
          {!isOne && (
            <DashboardSection title="Added by goal">
              {contributed.length > 0 ? (
                <Breakdown
                  label="Added by goal"
                  parts={contributed.map(({ id, name, contributions, previous }) => ({
                    id,
                    name,
                    amount: contributions,
                    previous,
                    href: `/goals/${id}`,
                  }))}
                />
              ) : (
                <p className="text-sm text-muted-foreground">Nothing was added to a goal in this period.</p>
              )}
            </DashboardSection>
          )}
          {recent.length > 0 && (
            <DashboardSection title="Latest in this period">
              <RecentActivity items={recent} />
            </DashboardSection>
          )}
        </div>
      </div>
    </>
  );
}
