import type { Metadata } from "next";
import { io } from "next/cache";
import { z } from "zod";
import { DashboardSection } from "@/components/dashboard-section";
import { PageHeader } from "@/components/layout/page-header";
import { BudgetList } from "@/features/budgets/components/budget-list";
import { CashFlowSummary } from "@/features/dashboard/components/cash-flow-summary";
import { SavingsPanel } from "@/features/dashboard/components/savings-panel";
import { getDashboard } from "@/features/dashboard/get-dashboard";
import { GoalList } from "@/features/goals/components/goal-list";
import { PocketList } from "@/features/pockets/components/pocket-list";
import { TransactionList } from "@/features/transactions/components/transaction-list";
import { monthToDate, today } from "@/lib/dates";

export const metadata: Metadata = { title: "Dashboard" };

/** From the first year a record can have. */
const monthInUrl = z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/);

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const selected = monthInUrl.safeParse((await searchParams).month);
  // Keeps the current date out of prerendered and prefetched pages, where it would go stale.
  await io();
  const thisMonth = today().slice(0, 7);
  const month = selected.success && selected.data < thisMonth ? selected.data : thisMonth;
  const period = monthToDate(month);
  const { position, cashFlow, previousCashFlow, savings, transactions, goals, budgets, pockets } =
    await getDashboard(period);
  return (
    <div className="space-y-5">
      <PageHeader title="Dashboard" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <SavingsPanel total={position.in_goals} {...savings} className="md:col-span-2" />
        <CashFlowSummary
          month={month}
          thisMonth={thisMonth}
          period={period}
          cashFlow={cashFlow}
          previousCashFlow={previousCashFlow}
          className="md:col-span-2 xl:col-span-1"
        />
        <DashboardSection title="Recent transactions" href="/transactions" className="md:col-span-2">
          <TransactionList transactions={transactions} />
        </DashboardSection>
        <DashboardSection title="Savings goals" href="/goals">
          <GoalList goals={goals} />
        </DashboardSection>
        <DashboardSection title="My Pockets" href="/pockets" className="xl:order-last">
          <PocketList pockets={pockets} unassigned={position.unassigned} />
        </DashboardSection>
        <DashboardSection title="Budgets" href="/budgets" className="md:col-span-2">
          <BudgetList budgets={budgets} />
        </DashboardSection>
      </div>
    </div>
  );
}
