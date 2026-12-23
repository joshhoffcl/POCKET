import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { DashboardSection } from "@/components/dashboard-section";
import { buttonVariants } from "@/components/ui/button";
import { addMonths, formatDateRange, formatMonth, type MonthPeriod } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { SummaryStat } from "./summary-stat";

/** Integer centavos. */
type CashFlow = { income: number; expenses: number };

export function CashFlowSummary({
  month,
  thisMonth,
  period,
  cashFlow,
  previousCashFlow,
  className,
}: {
  /** The selected month and the current one, as YYYY-MM. */
  month: string;
  thisMonth: string;
  period: MonthPeriod;
  cashFlow: CashFlow;
  previousCashFlow: CashFlow;
  className?: string;
}) {
  return (
    <DashboardSection
      title={formatMonth(month)}
      className={className}
      action={
        <nav aria-label="Month" className="-my-2 -mr-3 flex">
          <MonthLink month={addMonths(month, -1)} thisMonth={thisMonth} icon={<ChevronLeft aria-hidden="true" />} />
          <MonthLink month={addMonths(month, 1)} thisMonth={thisMonth} icon={<ChevronRight aria-hidden="true" />} />
        </nav>
      }
    >
      <dl className="grid gap-5 sm:grid-cols-3 xl:grid-cols-1">
        <SummaryStat label="Income" amount={cashFlow.income} previousAmount={previousCashFlow.income} />
        <SummaryStat label="Expenses" amount={cashFlow.expenses} previousAmount={previousCashFlow.expenses} />
        <SummaryStat
          label="Left over"
          amount={cashFlow.income - cashFlow.expenses}
          previousAmount={previousCashFlow.income - previousCashFlow.expenses}
        />
      </dl>
      <p className="mt-4 text-[0.8125rem] text-muted-foreground">
        {formatDateRange(period.from, period.to)}, compared with{" "}
        {formatDateRange(period.previousFrom, period.previousTo)}
      </p>
    </DashboardSection>
  );
}

function MonthLink({ month, thisMonth, icon }: { month: string; thisMonth: string; icon: ReactNode }) {
  const className = cn(buttonVariants({ variant: "ghost" }), "size-11 p-0");
  // Nothing can be recorded in the future, so there is nothing to show there.
  if (month > thisMonth) return <span className={cn(className, "pointer-events-none opacity-30")}>{icon}</span>;
  return (
    <Link
      href={month === thisMonth ? "/dashboard" : `/dashboard?month=${month}`}
      scroll={false}
      aria-label={`Show ${formatMonth(month)}`}
      className={className}
    >
      {icon}
    </Link>
  );
}
