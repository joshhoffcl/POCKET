import { ArrowLeftRight, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { EmptyState } from "@/components/empty-state";
import { FilterForm } from "@/components/filter-form";
import { SelectField } from "@/components/form/select-field";
import { TextField } from "@/components/form/text-field";
import { PageHeader } from "@/components/layout/page-header";
import { ListSkeleton } from "@/components/list-skeleton";
import { Pagination } from "@/components/pagination";
import { buttonVariants } from "@/components/ui/button";
import { GoalEntryList } from "@/features/goals/components/goal-entry-list";
import { getGoalHistory, getGoalNames } from "@/features/goals/data";
import { goalHistoryFilterSchema } from "@/features/goals/schemas";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Contributions" };

export default function ContributionsPage({ searchParams }: PageProps<"/goals/contributions">) {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <BackLink href="/goals">Savings goals</BackLink>
        <PageHeader title="Contributions" description="Every deposit and withdrawal, across all your goals." />
      </div>
      <Suspense fallback={<ListSkeleton />}>
        <Contributions searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Contributions({ searchParams }: Pick<PageProps<"/goals/contributions">, "searchParams">) {
  const { page, ...filters } = goalHistoryFilterSchema.parse(await searchParams);
  const [{ entries, total }, goals] = await Promise.all([getGoalHistory({ ...filters, page }), getGoalNames()]);
  const isFiltered = page > 1 || Object.values(filters).some(Boolean);
  return (
    <>
      <FilterForm label="Filter contributions" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SelectField
          name="goal"
          label="Goal"
          defaultValue={filters.goal}
          options={[{ value: "", label: "All goals" }, ...goals.map(({ id, name }) => ({ value: id, label: name }))]}
        />
        <SelectField
          name="type"
          label="Type"
          defaultValue={filters.type}
          options={[
            { value: "", label: "All types" },
            { value: "deposit", label: "Deposits" },
            { value: "withdrawal", label: "Withdrawals" },
          ]}
        />
        <TextField type="date" name="from" label="From" defaultValue={filters.from} />
        <TextField type="date" name="to" label="To" defaultValue={filters.to} />
      </FilterForm>
      <section aria-label="Contribution history" className="rounded-2xl bg-card p-5 sm:p-6">
        {entries.length > 0 ? (
          <GoalEntryList entries={entries} showGoal />
        ) : isFiltered ? (
          <EmptyState icon={SearchX} title="No contributions match" description="Widen the dates or choose another goal.">
            <Link href="/goals/contributions" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
              Clear filters
            </Link>
          </EmptyState>
        ) : (
          <EmptyState
            icon={ArrowLeftRight}
            title="No contributions yet"
            description="Deposits and withdrawals you record on a goal show up here."
          />
        )}
      </section>
      <Pagination page={page} total={total} pathname="/goals/contributions" params={filters} />
    </>
  );
}
