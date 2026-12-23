import { ChartColumn, Repeat } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { DashboardSection } from "@/components/dashboard-section";
import { EmptyState } from "@/components/empty-state";
import { SelectField } from "@/components/form/select-field";
import { RoundIcon } from "@/components/item-icon";
import { Breakdown, type Part } from "@/features/insights/components/breakdown";
import { Change, type Figure, Figures } from "@/features/insights/components/figures";
import { InsightsSkeleton } from "@/features/insights/components/insights-skeleton";
import { MoneyChart } from "@/features/insights/components/money-chart";
import { PeriodFilter } from "@/features/insights/components/period-filter";
import { getSpending, readPeriod } from "@/features/insights/data";
import { spendingFindings } from "@/features/insights/findings";
import { daysBetween, type Period } from "@/features/insights/period";
import type { CategoryTotal, Spending } from "@/features/insights/types";
import { categoryIcon } from "@/features/transactions/category-icon";
import { getCategories } from "@/features/transactions/data";
import { formatDate, formatDateRange } from "@/lib/dates";
import { formatPeso } from "@/lib/money";

export const metadata: Metadata = { title: "Income and expenses" };

type Props = Pick<PageProps<"/insights/spending">, "searchParams">;

export default function SpendingPage({ searchParams }: PageProps<"/insights/spending">) {
  return (
    <Suspense fallback={<InsightsSkeleton />}>
      <SpendingInsights searchParams={searchParams} />
    </Suspense>
  );
}

async function SpendingInsights({ searchParams }: Props) {
  const [{ filters, period }, categories, params] = await Promise.all([
    readPeriod(searchParams),
    getCategories(),
    searchParams,
  ]);
  const chosen = categories.find(({ id }) => id === z.uuid().safeParse(params.category).data);
  const spending = await getSpending(period, chosen?.id);
  const { months, recurring } = spending;
  const findings = spendingFindings(spending, {
    to: period.to,
    compared: formatDateRange(period.previousFrom, period.previousTo),
  });
  const series = [
    { key: "income" as const, label: "Income" },
    { key: "expenses" as const, label: "Expenses" },
  ].filter(({ key }) => !chosen || (chosen.type === "income") === (key === "income"));

  return (
    <>
      <PeriodFilter filters={filters} period={period}>
        <SelectField
          name="category"
          label="Category"
          hideLabel
          defaultValue={chosen?.id ?? ""}
          options={[
            { value: "", label: "All categories" },
            ...categories.map(({ id, name, type }) => ({
              value: id,
              label: type === "income" ? `${name} (income)` : name,
            })),
          ]}
        />
      </PeriodFilter>
      <Figures figures={chosen ? categoryFigures(spending, chosen.type) : allFigures(spending, period)} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <DashboardSection title={chosen ? `${chosen.name}, last 12 months` : "Last 12 months"}>
          {months.some(({ income, expenses }) => income + expenses > 0) ? (
            <MoneyChart
              label={chosen ? `${chosen.name} by month` : "Income and expenses by month"}
              points={months.map((month) => ({ ...month, net: month.income - month.expenses }))}
              series={series}
              tableOnly={chosen ? [] : [{ key: "net", label: "Net" }]}
              bucket="month"
            />
          ) : (
            <EmptyState
              icon={ChartColumn}
              title="Nothing to chart yet"
              description="There are no records in these 12 months."
            />
          )}
        </DashboardSection>
        {chosen?.type !== "income" && (
          <DashboardSection title="What stands out" className="self-start">
            {findings.length > 0 ? (
              <ul className="space-y-4">
                {findings.map(({ title, detail }) => (
                  <li key={title}>
                    <p className="text-sm font-medium">{title}</p>
                    <p className="text-[0.8125rem] text-muted-foreground">{detail}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                There aren’t enough expenses yet to point anything out. This fills in as you record more.
              </p>
            )}
          </DashboardSection>
        )}
      </div>
      {!chosen && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <CategorySection title="Expenses by category" type="expense" spending={spending} period={period} />
          <CategorySection title="Income by source" type="income" spending={spending} period={period} />
        </div>
      )}
      {recurring.length > 0 && (
        <DashboardSection title="Expenses that repeat">
          <p className="-mt-3 mb-4 text-[0.8125rem] text-muted-foreground">
            The same name and category in at least 3 of the 6 calendar months up to {formatDate(period.to)}, with the
            average for a month.
          </p>
          <ul className="grid gap-x-10 gap-y-4 lg:grid-cols-2">
            {recurring.map(({ title, category, icon, months, monthly, last_on }) => (
              <li key={`${title} ${category}`} className="flex items-start gap-3">
                <RoundIcon icon={categoryIcon(icon)} className="size-10" />
                <div className="min-w-0 flex-1 text-[0.8125rem] text-muted-foreground">
                  <div className="flex items-baseline justify-between gap-4 text-sm font-medium text-foreground">
                    <p className="min-w-0 wrap-anywhere">{title}</p>
                    <p className="shrink-0 tabular-nums">{formatPeso(monthly)}</p>
                  </div>
                  <p>
                    <Repeat aria-hidden="true" className="mr-1 inline size-3.5 -translate-y-px" />
                    {months} of 6 months, last on {formatDate(last_on)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </DashboardSection>
      )}
    </>
  );
}

function allFigures({ current, previous }: Spending, { from, to, previousFrom, previousTo }: Period): Figure[] {
  const net = current.income - current.expenses;
  const perDay = (expenses: number, first: string, last: string) => Math.round(expenses / (daysBetween(first, last) + 1));
  const daily = perDay(current.expenses, from, to);
  return [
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
      metric: "perDay",
      value: formatPeso(daily),
      detail: <Change current={daily} previous={perDay(previous.expenses, previousFrom, previousTo)} />,
    },
  ];
}

function categoryFigures({ current, previous, months }: Spending, type: CategoryTotal["type"]): Figure[] {
  const key = type === "income" ? "income" : "expenses";
  const active = months.filter((month) => month[key] > 0);
  const yearTotal = active.reduce((sum, month) => sum + month[key], 0);
  return [
    {
      metric: "categoryTotal",
      value: formatPeso(current[key]),
      detail: <Change current={current[key]} previous={previous[key]} />,
    },
    { metric: "records", value: String(current.count), detail: `${previous.count} in the period before` },
    {
      metric: "perRecord",
      value: current.count > 0 ? formatPeso(Math.round(current[key] / current.count)) : "–",
      detail: "for each transaction",
    },
    {
      metric: "perMonth",
      value: active.length > 0 ? formatPeso(Math.round(yearTotal / active.length)) : "–",
      detail: `${active.length} of the last 12 months`,
    },
  ];
}

function CategorySection({
  title,
  type,
  spending,
  period: { from, to },
}: {
  title: string;
  type: CategoryTotal["type"];
  spending: Spending;
  period: Period;
}) {
  const parts: Part[] = spending.categories
    .filter((category) => category.type === type && category.amount > 0)
    .map(({ id, name, amount, previous }) => ({
      id,
      name,
      amount,
      previous,
      href: `/transactions?${new URLSearchParams({ type, category: id, from, to })}`,
    }));
  return (
    <DashboardSection title={title} className="self-start">
      {parts.length > 0 ? (
        <Breakdown parts={parts} label={title} />
      ) : (
        <p className="text-sm text-muted-foreground">
          No {type === "income" ? "income is" : "expenses are"} dated inside this period.{" "}
          <Link href="/transactions" className="font-medium text-foreground underline underline-offset-4">
            Go to transactions
          </Link>
        </p>
      )}
    </DashboardSection>
  );
}
