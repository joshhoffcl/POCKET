import { SearchX, WalletCards } from "lucide-react";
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
import { Pagination } from "@/components/pagination";
import { buttonVariants } from "@/components/ui/button";
import { MoneyPositionSummary } from "@/features/pockets/components/money-position";
import { NewPocketButton } from "@/features/pockets/components/new-pocket-button";
import { PocketCard } from "@/features/pockets/components/pocket-card";
import { getMoneyPosition, getPocketOptions, getPockets } from "@/features/pockets/data";
import { pocketFilterSchema } from "@/features/pockets/schemas";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "My Pockets" };

export default function PocketsPage({ searchParams }: PageProps<"/pockets">) {
  return (
    <div className="space-y-5">
      <PageHeader
        title="My Pockets"
        description="Set money aside for what it’s meant for."
        action={<NewPocketButton />}
      />
      <Suspense fallback={<ListSkeleton />}>
        <Pockets searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const empty = {
  active: {
    title: "No pockets yet",
    description: "Create one for groceries, transport or anything else you want to keep money aside for.",
  },
  archived: { title: "No archived pockets", description: "Pockets you archive are kept here with their history." },
};

async function Pockets({ searchParams }: Pick<PageProps<"/pockets">, "searchParams">) {
  const { page, ...filters } = pocketFilterSchema.parse(await searchParams);
  const [{ pockets, total }, options, position] = await Promise.all([
    getPockets({ ...filters, page }),
    getPocketOptions(),
    getMoneyPosition(),
  ]);
  return (
    <>
      {options.length > 0 && <MoneyPositionSummary position={position} />}
      <FilterForm label="Filter pockets" className="grid grid-cols-2 gap-3 lg:grid-cols-[18rem_1fr_13rem]">
        <div className="col-span-2 lg:col-span-1">
          <ChoiceField
            name="status"
            label="Status"
            hideLabel
            defaultValue={filters.status}
            choices={[
              { value: "active", label: "Active" },
              { value: "archived", label: "Archived" },
            ]}
          />
        </div>
        <TextField
          type="search"
          name="q"
          label="Search pockets"
          hideLabel
          placeholder="Search pockets"
          defaultValue={filters.q}
        />
        <SelectField
          name="sort"
          label="Sort by"
          hideLabel
          defaultValue={filters.sort}
          options={[
            { value: "name", label: "Name" },
            { value: "balance", label: "Largest balance" },
            { value: "newest", label: "Newest" },
          ]}
        />
      </FilterForm>
      <section aria-labelledby="pocket-results">
        <h2 id="pocket-results" className="sr-only">
          {filters.status === "active" ? "Active" : "Archived"} pockets
        </h2>
        {pockets.length > 0 ? (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {pockets.map((pocket) => (
              <PocketCard key={pocket.id} pocket={pocket} pockets={options} unassigned={position.unassigned} />
            ))}
          </ul>
        ) : (
          <div className="rounded-2xl bg-card">
            {filters.q || page > 1 ? (
              <EmptyState icon={SearchX} title="No pockets match" description="Try a different name, or clear the search.">
                <Link href="/pockets" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
                  Clear filters
                </Link>
              </EmptyState>
            ) : (
              <EmptyState icon={WalletCards} {...empty[filters.status]} />
            )}
          </div>
        )}
      </section>
      <Pagination page={page} total={total} pathname="/pockets" params={filters} />
    </>
  );
}
