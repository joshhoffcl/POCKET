import { Gauge } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { DashboardSection } from "@/components/dashboard-section";
import { EmptyState } from "@/components/empty-state";
import { SelectField } from "@/components/form/select-field";
import { buttonVariants } from "@/components/ui/button";
import { budgetsByCategory } from "@/features/insights/budgets";
import { BudgetUseList } from "@/features/insights/components/budget-use-list";
import { Figures } from "@/features/insights/components/figures";
import { InsightsSkeleton } from "@/features/insights/components/insights-skeleton";
import { MoneyChart } from "@/features/insights/components/money-chart";
import { PeriodFilter } from "@/features/insights/components/period-filter";
import { getBudgetUse, readPeriod } from "@/features/insights/data";
import { getCategories } from "@/features/transactions/data";
import { formatPeso, percentOf } from "@/lib/money";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Budget insights" };

export default function BudgetInsightsPage({ searchParams }: PageProps<"/insights/budgets">) {
  return (
    <Suspense fallback={<InsightsSkeleton />}>
      <BudgetInsights searchParams={searchParams} />
    </Suspense>
  );
}

async function BudgetInsights({ searchParams }: Pick<PageProps<"/insights/budgets">, "searchParams">) {
  const [{ filters, period }, allCategories, params] = await Promise.all([
    readPeriod(searchParams),
    getCategories(),
    searchParams,
  ]);
  const categories = allCategories.filter(({ type }) => type === "expense");
  const chosen = categories.find(({ id }) => id === z.uuid().safeParse(params.category).data);
  const { budgets, months } = await getBudgetUse(period, chosen?.id);
  const byCategory = budgetsByCategory(budgets);
  const limit = byCategory.reduce((sum, { amount }) => sum + amount, 0);
  const spent = byCategory.reduce((sum, { spent }) => sum + spent, 0);
  const hasHistory = months.some(({ amount }) => amount > 0);

  return (
    <>
      <PeriodFilter filters={filters} period={period} isCompared={false}>
        <SelectField
          name="category"
          label="Category"
          hideLabel
          defaultValue={chosen?.id ?? ""}
          options={[
            { value: "", label: "All categories" },
            ...categories.map(({ id, name }) => ({ value: id, label: name })),
          ]}
        />
      </PeriodFilter>
      {budgets.length > 0 ? (
        <Figures
          figures={[
            {
              metric: "budgeted",
              value: formatPeso(limit),
              detail: `${budgets.length} ${budgets.length === 1 ? "budget" : "budgets"}`,
            },
            { metric: "budgetSpent", value: formatPeso(spent) },
            { metric: "budgetLeft", value: formatPeso(limit - spent) },
            { metric: "budgetUse", value: `${percentOf(spent, limit)}%` },
          ]}
        />
      ) : (
        <div className="rounded-2xl bg-card">
          <EmptyState
            icon={Gauge}
            title={chosen ? `No budget for ${chosen.name} in this period` : "No budgets in this period"}
            description="Set a monthly limit for a category to see how your spending compares."
          >
            <Link href="/budgets" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
              Go to budgets
            </Link>
          </EmptyState>
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {budgets.length > 0 && (
          <DashboardSection title="By category" className="self-start">
            <BudgetUseList categories={byCategory} />
          </DashboardSection>
        )}
        {hasHistory && (
          <DashboardSection title={chosen ? `${chosen.name}, last 12 months` : "Last 12 months"} className="self-start">
            <MoneyChart
              label="Budgeted and spent by month"
              points={months.map((month) => ({ ...month, left: month.amount - month.spent }))}
              series={[
                { key: "amount", label: "Budgeted" },
                { key: "spent", label: "Spent" },
              ]}
              tableOnly={[{ key: "left", label: "Left" }]}
              bucket="month"
            />
            <p className="mt-2 text-[0.8125rem] text-muted-foreground">
              A budget counts in the month it starts. Spending outside a budget isn’t shown here.
            </p>
          </DashboardSection>
        )}
      </div>
    </>
  );
}
