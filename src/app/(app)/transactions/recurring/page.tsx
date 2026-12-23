import { CalendarClock } from "lucide-react";
import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { DashboardSection } from "@/components/dashboard-section";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { LedgerRow } from "@/components/ledger-row";
import { ListSkeleton } from "@/components/list-skeleton";
import { getPocketOptions } from "@/features/pockets/data";
import { DueList } from "@/features/recurring/components/due-list";
import { NewRecurringButton, RecurringActions } from "@/features/recurring/components/recurring-actions";
import type { RecurringOptions } from "@/features/recurring/components/recurring-form";
import { getDueItems, getRecurring } from "@/features/recurring/data";
import { describeSchedule, plannedTotals } from "@/features/recurring/schedule";
import type { RecurringTransaction } from "@/features/recurring/types";
import { categoryIcon } from "@/features/transactions/category-icon";
import { getCategories } from "@/features/transactions/data";
import { addDays, formatDate, today } from "@/lib/dates";
import { formatPeso } from "@/lib/money";

export const metadata: Metadata = { title: "Recurring transactions" };

const AHEAD = 30;

export default function RecurringPage() {
  return (
    <div className="space-y-5">
      <BackLink href="/transactions">Transactions</BackLink>
      <PageHeader
        title="Recurring transactions"
        description="Plan what comes back, like rent or a salary. A plan isn’t a transaction until it’s recorded."
        action={
          <Suspense fallback={<NewRecurringButton />}>
            <NewRecurring />
          </Suspense>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <Recurring />
      </Suspense>
    </div>
  );
}

const getOptions = async (): Promise<RecurringOptions> => {
  const [categories, pockets] = await Promise.all([getCategories(), getPocketOptions()]);
  return { categories, pockets };
};

async function NewRecurring() {
  return <NewRecurringButton options={await getOptions()} />;
}

async function Recurring() {
  const [plans, due, options] = await Promise.all([getRecurring(), getDueItems(), getOptions()]);
  await io();
  const active = plans.filter(({ next_on, paused_at }) => next_on !== null && paused_at === null);
  const resting = plans.filter((plan) => !active.includes(plan));
  const planned = plannedTotals(active, addDays(today(), AHEAD));
  if (plans.length === 0) {
    return (
      <div className="rounded-2xl bg-card">
        <EmptyState
          icon={CalendarClock}
          title="Nothing planned yet"
          description="Plan your rent, bills or salary once. POCKET tells you when each one is due."
        />
      </div>
    );
  }
  return (
    <>
      {due.total > 0 && (
        <DashboardSection title={`Waiting for you (${due.total})`}>
          <DueList items={due.items} options={options} />
          {due.total > due.items.length && (
            <p className="mt-4 border-t pt-4 text-sm text-muted-foreground">
              These are the oldest {due.items.length}. The others show once you record or skip some.
            </p>
          )}
        </DashboardSection>
      )}
      {active.length > 0 && (
        <DashboardSection title="Coming up">
          <dl className="mb-5 flex flex-wrap gap-x-10 gap-y-3 border-b pb-5">
            {planned.income > 0 && <Planned label="Planned income" amount={planned.income} />}
            <Planned label="Planned expenses" amount={planned.expense} />
          </dl>
          <PlanList plans={active} options={options} />
        </DashboardSection>
      )}
      {resting.length > 0 && (
        <DashboardSection title="Paused and finished">
          <PlanList plans={resting} options={options} />
        </DashboardSection>
      )}
    </>
  );
}

function Planned({ label, amount }: { label: string; amount: number }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">
        {label}, next {AHEAD} days
      </dt>
      <dd className="text-xl font-semibold tracking-tight tabular-nums">{formatPeso(amount)}</dd>
    </div>
  );
}

function PlanList({ plans, options }: { plans: RecurringTransaction[]; options: RecurringOptions }) {
  return (
    <ul className="divide-y">
      {plans.map((plan) => (
        <LedgerRow
          key={plan.id}
          icon={categoryIcon(plan.category.icon)}
          title={plan.title}
          details={
            <>
              {plan.paused_at ? "Paused" : plan.next_on ? <>Next {formatDate(plan.next_on)}</> : "Finished"} ·{" "}
              {describeSchedule(plan)}
              {plan.ends_on && ` until ${formatDate(plan.ends_on)}`}
            </>
          }
          note={plan.notes}
          recorded={plan.is_automatic ? "Recorded automatically on the day" : "Asks you first on the day"}
          amount={plan.type === "income" ? plan.amount : -plan.amount}
        >
          <RecurringActions plan={plan} options={options} />
        </LedgerRow>
      ))}
    </ul>
  );
}
