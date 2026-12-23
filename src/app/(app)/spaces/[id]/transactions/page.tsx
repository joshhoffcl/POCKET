import { ArrowLeftRight, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { FilterForm } from "@/components/filter-form";
import { ChoiceField } from "@/components/form/choice-field";
import { SelectField } from "@/components/form/select-field";
import { TextField } from "@/components/form/text-field";
import { ListSkeleton } from "@/components/list-skeleton";
import { MoreFilters } from "@/components/more-filters";
import { Pagination } from "@/components/pagination";
import { buttonVariants } from "@/components/ui/button";
import { getPeople, requireSpace } from "@/features/spaces/data";
import { permissions } from "@/features/spaces/permissions";
import { NewSharedTransactionButton } from "@/features/transactions/components/new-shared-transaction-button";
import { SharedTransactionList } from "@/features/transactions/components/shared-transaction-list";
import { getCategories } from "@/features/transactions/data";
import { sharedTransactionFilterSchema } from "@/features/transactions/schemas";
import { getSharedTransactions } from "@/features/transactions/shared-data";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Shared transactions" };

export default function SharedTransactionsPage(props: PageProps<"/spaces/[id]/transactions">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <SharedTransactions {...props} />
    </Suspense>
  );
}

async function SharedTransactions({ params, searchParams }: PageProps<"/spaces/[id]/transactions">) {
  const space = await requireSpace(params);
  const { page, ...filters } = sharedTransactionFilterSchema.parse(await searchParams);
  const [{ transactions, total }, people, categories] = await Promise.all([
    getSharedTransactions(space.id, { ...filters, page }),
    getPeople(space.id),
    getCategories(),
  ]);
  const { type, q, category, member, status, from, to, sort } = filters;
  const everyone = [...people.values()];
  const extraFilters = [category, member, status, from, to, sort !== "newest"].filter(Boolean).length;
  const isFiltered = page > 1 || extraFilters > 0 || q !== "" || type !== "";
  const pathname = `/spaces/${space.id}/transactions`;
  const { canRecord } = permissions(space);
  return (
    <>
      <div className="flex min-h-11 items-center justify-between gap-4">
        <h2 className="text-lg font-semibold">Transactions</h2>
        {canRecord && <NewSharedTransactionButton space={space} people={everyone} categories={categories} />}
      </div>
      <FilterForm label="Filter transactions" className="grid grid-cols-2 items-end gap-3 lg:grid-cols-3">
        <div className="col-span-full lg:col-span-1">
          <ChoiceField
            name="type"
            label="Type"
            hideLabel
            defaultValue={type}
            choices={[
              { value: "", label: "All" },
              { value: "income", label: "Income" },
              { value: "expense", label: "Expenses" },
            ]}
          />
        </div>
        <TextField type="search" name="q" label="Search transactions" hideLabel placeholder="Search" defaultValue={q} />
        <MoreFilters activeCount={extraFilters}>
          <SelectField
            name="member"
            label="Member"
            defaultValue={member}
            options={[
              { value: "", label: "Everyone" },
              ...everyone.map((person) => ({ value: person.user_id, label: person.full_name })),
            ]}
          />
          <SelectField
            name="category"
            label="Category"
            defaultValue={category}
            options={[
              { value: "", label: "All categories" },
              ...categories
                .filter((option) => !type || option.type === type)
                .map((option) => ({ value: option.id, label: option.name })),
            ]}
          />
          <SelectField
            name="status"
            label="Status"
            defaultValue={status}
            options={[
              { value: "", label: "Any status" },
              { value: "unsplit", label: "Not split" },
              { value: "unsettled", label: "To settle" },
              { value: "settled", label: "Settled" },
              { value: "voided", label: "Voided" },
            ]}
          />
          <SelectField
            name="sort"
            label="Sort by"
            defaultValue={sort}
            options={[
              { value: "newest", label: "Newest" },
              { value: "oldest", label: "Oldest" },
              { value: "largest", label: "Largest amount" },
              { value: "smallest", label: "Smallest amount" },
            ]}
          />
          <TextField type="date" name="from" label="From" defaultValue={from} />
          <TextField type="date" name="to" label="To" defaultValue={to} />
        </MoreFilters>
      </FilterForm>
      <section aria-label="Results" className="rounded-2xl bg-card p-5 sm:p-6">
        {transactions.length > 0 ? (
          <SharedTransactionList transactions={transactions} people={people} space={space} />
        ) : isFiltered ? (
          <EmptyState icon={SearchX} title="No transactions match" description="Try a wider search or other dates.">
            <Link href={pathname} className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
              Clear filters
            </Link>
          </EmptyState>
        ) : (
          <EmptyState
            icon={ArrowLeftRight}
            title="No shared transactions yet"
            description={
              canRecord
                ? "Add what someone paid for the group, and split it if you like."
                : "What people pay for the group shows up here."
            }
          />
        )}
      </section>
      <Pagination page={page} total={total} pathname={pathname} params={filters} />
    </>
  );
}
