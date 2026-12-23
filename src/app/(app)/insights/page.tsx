import { ChartColumn } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardSection } from "@/components/dashboard-section";
import { EmptyState } from "@/components/empty-state";
import { Change, Figures } from "@/features/insights/components/figures";
import { InsightsSkeleton } from "@/features/insights/components/insights-skeleton";
import { MoneyChart } from "@/features/insights/components/money-chart";
import { PeriodFilter } from "@/features/insights/components/period-filter";
import { RecentActivity } from "@/features/insights/components/recent-activity";
import { getOverview, readPeriod } from "@/features/insights/data";
import { formatPeso, percentOf } from "@/lib/money";

export const metadata: Metadata = { title: "Insights" };

export default function InsightsPage({ searchParams }: PageProps<"/insights">) {
  return (
    <Suspense fallback={<InsightsSkeleton />}>
      <Overview searchParams={searchParams} />
    </Suspense>
  );
}

async function Overview({ searchParams }: Pick<PageProps<"/insights">, "searchParams">) {
  const { filters, period } = await readPeriod(searchParams);
  const { current, previous, series, goals, budgets, recent } = await getOverview(period);
  const net = current.income - current.expenses;
  return (
    <>
      <PeriodFilter filters={filters} period={period} />
      <Figures
        figures={[
          {
            metric: "income",
            value: formatPeso(current.income),
            detail: <Change current={current.income} previous={previous.income} />,
          },
          {
            metric: "expenses",
            value: formatPeso(current.expenses),
            detail: <Change current={current.expenses} previous={previous.expenses} />,
          },
          {
            metric: "netCashFlow",
            value: formatPeso(net),
            detail: <Change current={net} previous={previous.income - previous.expenses} />,
          },
          {
            metric: "savingsRate",
            value: current.income > 0 ? `${percentOf(net, current.income)}%` : "–",
            detail: current.income > 0 ? "of income wasn’t spent" : "No income in this period",
          },
          {
            metric: "contributions",
            value: formatPeso(current.contributions),
            detail: <Change current={current.contributions} previous={previous.contributions} />,
          },
          { metric: "activeGoals", value: String(goals.active), detail: "Today" },
          { metric: "completedGoals", value: String(goals.completed), detail: "Today" },
          {
            metric: "budgetUse",
            value: budgets.count > 0 ? `${percentOf(budgets.spent, budgets.amount)}%` : "–",
            detail:
              budgets.count > 0
                ? `${formatPeso(budgets.spent)} of ${formatPeso(budgets.amount)}`
                : "No budgets in this period",
          },
        ]}
      />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <DashboardSection title="Income and expenses">
          {current.income + current.expenses > 0 ? (
            <MoneyChart
              label="Income and expenses"
              points={series.map((point) => ({ ...point, net: point.income - point.expenses }))}
              series={[
                { key: "income", label: "Income" },
                { key: "expenses", label: "Expenses" },
              ]}
              tableOnly={[{ key: "net", label: "Net" }]}
              bucket={period.bucket}
            />
          ) : (
            <EmptyState
              icon={ChartColumn}
              title="Nothing to chart yet"
              description="No income or expenses are dated inside this period."
            />
          )}
        </DashboardSection>
        <DashboardSection title="Recent activity" className="self-start">
          {recent.length > 0 ? (
            <RecentActivity items={recent} />
          ) : (
            <p className="text-sm text-muted-foreground">Nothing was recorded for this period.</p>
          )}
        </DashboardSection>
      </div>
    </>
  );
}
