import { ChartColumn } from "lucide-react";
import { DashboardSection } from "@/components/dashboard-section";
import { EmptyState } from "@/components/empty-state";
import { nameOf } from "@/features/spaces/people";
import type { SpacePerson, SpaceSummary } from "@/features/spaces/types";
import { formatMoney, percentOf } from "@/lib/money";
import { budgetsByCategory } from "../budgets";
import { goalCompletion } from "../goals";
import type { SharedInsights as Data } from "../types";
import { Breakdown } from "./breakdown";
import { BudgetUseList } from "./budget-use-list";
import { Change, Figures } from "./figures";
import { GoalsCompared } from "./goals-compared";
import { MoneyChart } from "./money-chart";

/** One space's insights: the same on the space's own page and under Insights. */
export function SharedInsights({
  space,
  data,
  people,
}: {
  space: Pick<SpaceSummary, "id" | "currency">;
  data: Data;
  people: Map<string, SpacePerson>;
}) {
  const { current, previous, months, categories, members, goals, budgets, debts } = data;
  const { currency } = space;
  const money = (amount: number) => formatMoney(amount, currency);
  const base = `/spaces/${space.id}`;
  const byCategory = budgetsByCategory(budgets);
  const limit = budgets.reduce((sum, { amount }) => sum + amount, 0);
  const spent = budgets.reduce((sum, budget) => sum + budget.spent, 0);
  const { held, targets } = goalCompletion(goals);
  const expenses = categories.filter(({ type, amount }) => type === "expense" && amount > 0);
  // In the order they joined. Sorting by amount would turn it into a ranking.
  const order = [...people.keys()];
  const contributions = members
    .map(({ id, amount }) => ({ id: id ?? "gone", name: nameOf(people, id), amount, place: order.indexOf(id ?? "") }))
    .sort((a, b) => (a.place < 0 ? order.length : a.place) - (b.place < 0 ? order.length : b.place));

  return (
    <>
      <Figures
        figures={[
          {
            metric: "sharedIncome",
            value: money(current.income),
            detail: <Change current={current.income} previous={previous.income} currency={currency} />,
          },
          {
            metric: "sharedExpenses",
            value: money(current.expenses),
            detail: <Change current={current.expenses} previous={previous.expenses} currency={currency} />,
          },
          {
            metric: "sharedContributions",
            value: money(current.contributions),
            detail: <Change current={current.contributions} previous={previous.contributions} currency={currency} />,
          },
          {
            metric: "sharedWithdrawals",
            value: money(current.withdrawals),
            detail: <Change current={current.withdrawals} previous={previous.withdrawals} currency={currency} />,
          },
          {
            metric: "sharedHeld",
            value: money(goals.reduce((sum, { balance }) => sum + balance, 0)),
            detail: "Today",
          },
          {
            metric: "goalCompletion",
            value: targets > 0 ? `${percentOf(held, targets)}%` : "–",
            detail:
              goals.length > 0
                ? `${goals.filter(({ status }) => status === "completed").length} of ${goals.length} completed`
                : "No open goals",
          },
          {
            metric: "budgetUse",
            value: limit > 0 ? `${percentOf(spent, limit)}%` : "–",
            detail: limit > 0 ? `${money(spent)} of ${money(limit)}` : "No budgets in this period",
          },
          {
            metric: "openShares",
            value: money(debts.open),
            detail:
              debts.i_owe > 0 || debts.owed_to_me > 0
                ? [
                    debts.i_owe > 0 && `You owe ${money(debts.i_owe)}`,
                    debts.owed_to_me > 0 && `${money(debts.owed_to_me)} owed to you`,
                  ]
                    .filter(Boolean)
                    .join(", ")
                : "Today",
          },
        ]}
      />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <DashboardSection title="Income and expenses">
          {months.some(({ income, expenses }) => income + expenses > 0) ? (
            <MoneyChart
              label="Shared income and expenses by month"
              points={months.map((month) => ({ ...month, net: month.income - month.expenses }))}
              series={[
                { key: "income", label: "Income" },
                { key: "expenses", label: "Expenses" },
              ]}
              tableOnly={[{ key: "net", label: "Net" }]}
              bucket="month"
              currency={currency}
            />
          ) : (
            <EmptyState
              icon={ChartColumn}
              title="Nothing to chart yet"
              description="There are no shared transactions in these 12 months."
            />
          )}
        </DashboardSection>
        <DashboardSection title="Shared savings">
          {months.some(({ contributions, withdrawals }) => contributions + withdrawals > 0) ? (
            <MoneyChart
              label="Added to and taken out of shared goals by month"
              points={months}
              series={[
                { key: "contributions", label: "Added" },
                { key: "withdrawals", label: "Taken out" },
              ]}
              bucket="month"
              currency={currency}
            />
          ) : (
            <EmptyState
              icon={ChartColumn}
              title="Nothing to chart yet"
              description="Nothing was added to a shared goal in these 12 months."
            />
          )}
        </DashboardSection>
        <DashboardSection title="Expenses by category" className="self-start">
          {expenses.length > 0 ? (
            <Breakdown
              label="Expenses by category"
              currency={currency}
              parts={expenses.map(({ id, name, amount, previous }) => ({ id, name, amount, previous }))}
            />
          ) : (
            <p className="text-sm text-muted-foreground">No shared expenses are dated inside this period.</p>
          )}
        </DashboardSection>
        <DashboardSection title="Added to goals by member" className="self-start">
          {contributions.length > 0 ? (
            <>
              <Breakdown label="Added to goals by member" currency={currency} parts={contributions} />
              <p className="mt-5 text-[0.8125rem] text-muted-foreground">
                Only deposits into shared goals, in the order people joined. Someone may take part in other ways, such
                as paying shared bills, so this doesn’t measure what anyone does for the space.
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Nobody added money to a shared goal in this period.</p>
          )}
        </DashboardSection>
        {byCategory.length > 0 && (
          <DashboardSection title="Budgets" href={`${base}/budgets`} className="self-start">
            <BudgetUseList categories={byCategory} currency={currency} />
          </DashboardSection>
        )}
        {goals.length > 0 && (
          <DashboardSection title="Goals compared" href={`${base}/goals`} className="self-start">
            <GoalsCompared goals={goals} base={`${base}/goals`} currency={currency} />
          </DashboardSection>
        )}
      </div>
    </>
  );
}
