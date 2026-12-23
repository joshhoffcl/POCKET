import { ArrowLeftRight, CalendarClock, ReceiptText, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { FilterForm } from "@/components/filter-form";
import { ChoiceField } from "@/components/form/choice-field";
import { SelectField } from "@/components/form/select-field";
import { TextField } from "@/components/form/text-field";
import { PageHeader } from "@/components/layout/page-header";
import { ListSkeleton } from "@/components/list-skeleton";
import { MoreFilters } from "@/components/more-filters";
import { Pagination } from "@/components/pagination";
import { buttonVariants } from "@/components/ui/button";
import { getPocketOptions } from "@/features/pockets/data";
import { NewTransactionButton } from "@/features/transactions/components/new-transaction-button";
import { TransactionHistory } from "@/features/transactions/components/transaction-history";
import { getCategories, getTransactions, getTransactionTotals } from "@/features/transactions/data";
import { transactionFilterSchema } from "@/features/transactions/schemas";
import { formatPeso } from "@/lib/money";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Transactions" };

export default function TransactionsPage({ searchParams }: PageProps<"/transactions">) {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Transactions"
        description="Record what comes in and what goes out."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/transactions/recurring" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
              <CalendarClock aria-hidden="true" />
              Recurring
            </Link>
            <Link href="/transactions/receipts" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
              <ReceiptText aria-hidden="true" />
              Receipts
            </Link>
            <Suspense fallback={<NewTransactionButton />}>
              <NewTransaction />
            </Suspense>
          </div>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <Transactions searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewTransaction() {
  const [categories, pockets] = await Promise.all([getCategories(), getPocketOptions()]);
  return <NewTransactionButton options={{ categories, pockets }} />;
}

async function Transactions({ searchParams }: Pick<PageProps<"/transactions">, "searchParams">) {
  const { page, ...filters } = transactionFilterSchema.parse(await searchParams);
  const [{ transactions, total }, totals, categories, pockets] = await Promise.all([
    getTransactions({ ...filters, page }),
    getTransactionTotals(filters),
    getCategories(),
    getPocketOptions(),
  ]);
  const { type, q, category, from, to, sort } = filters;
  const extraFilters = [category, from, to, sort !== "newest"].filter(Boolean).length;
  const isFiltered = page > 1 || extraFilters > 0 || q !== "" || type !== "";
  const stats = [
    ...(type === "expense" ? [] : [{ label: "Income", amount: totals.income }]),
    ...(type === "income" ? [] : [{ label: "Expenses", amount: totals.expenses }]),
  ];
  return (
    <>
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
        <TextField
          type="search"
          name="q"
          label="Search transactions"
          hideLabel
          placeholder="Search"
          defaultValue={q}
        />
        <MoreFilters activeCount={extraFilters}>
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
          <TextField type="date" name="from" label="From" defaultValue={from} />
          <TextField type="date" name="to" label="To" defaultValue={to} />
        </MoreFilters>
      </FilterForm>
      <section aria-labelledby="transaction-results" className="rounded-2xl bg-card p-5 sm:p-6">
        <h2 id="transaction-results" className="sr-only">
          Results
        </h2>
        {transactions.length > 0 ? (
          <>
            <dl className="mb-5 flex flex-wrap gap-x-10 gap-y-3 border-b pb-5">
              {stats.map(({ label, amount }) => (
                <div key={label}>
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="text-xl font-semibold tracking-tight tabular-nums">{formatPeso(amount)}</dd>
                </div>
              ))}
            </dl>
            <TransactionHistory transactions={transactions} categories={categories} pockets={pockets} />
          </>
        ) : isFiltered ? (
          <EmptyState icon={SearchX} title="No transactions match" description="Try a wider search or other dates.">
            <Link href="/transactions" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
              Clear filters
            </Link>
          </EmptyState>
        ) : (
          <EmptyState
            icon={ArrowLeftRight}
            title="No transactions yet"
            description="Add your first income or expense, and your totals will build from there."
          />
        )}
      </section>
      <Pagination page={page} total={total} pathname="/transactions" params={filters} />
    </>
  );
}
