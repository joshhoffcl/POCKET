import { ArrowLeftRight } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AmountProgress } from "@/components/amount-progress";
import { BackLink } from "@/components/back-link";
import { DashboardSection } from "@/components/dashboard-section";
import { EmptyState } from "@/components/empty-state";
import { FilterForm } from "@/components/filter-form";
import { ChoiceField } from "@/components/form/choice-field";
import { PageHeader } from "@/components/layout/page-header";
import { ListSkeleton } from "@/components/list-skeleton";
import { Pagination } from "@/components/pagination";
import { PocketActions } from "@/features/pockets/components/pocket-actions";
import { PocketActivityList } from "@/features/pockets/components/pocket-activity-list";
import { PocketIcon } from "@/features/pockets/components/pocket-icon";
import { getMoneyPosition, getPocket, getPocketActivity, getPocketOptions } from "@/features/pockets/data";
import { pocketActivityFilterSchema } from "@/features/pockets/schemas";
import { formatDate } from "@/lib/dates";
import { formatPeso } from "@/lib/money";
import { recordId } from "@/lib/validation";

export const metadata: Metadata = { title: "Pocket" };

export default function PocketPage(props: PageProps<"/pockets/[id]">) {
  return (
    <div className="space-y-5">
      <BackLink href="/pockets">My Pockets</BackLink>
      <Suspense fallback={<ListSkeleton />}>
        <PocketDetails {...props} />
      </Suspense>
    </div>
  );
}

const empty = {
  all: {
    title: "Nothing here yet",
    description: "Add money to this pocket, or choose it when you record a transaction.",
  },
  spending: { title: "No spending yet", description: "Choose this pocket when you record an expense." },
  moves: { title: "No money moved yet", description: "Add money to this pocket to start using it." },
};

async function PocketDetails({ params, searchParams }: PageProps<"/pockets/[id]">) {
  const id = recordId.safeParse((await params).id);
  if (!id.success) notFound();
  const filters = pocketActivityFilterSchema.parse(await searchParams);
  const [pocket, { activity, total }, pockets, position] = await Promise.all([
    getPocket(id.data),
    getPocketActivity(id.data, filters),
    getPocketOptions(),
    getMoneyPosition(),
  ]);
  if (!pocket) notFound();

  const facts = [
    ["Status", pocket.archived_at ? "Archived" : "Active"],
    ["Put in", formatPeso(pocket.allocated)],
    ["Spent", formatPeso(pocket.spent)],
    ["Below zero", pocket.allow_overspend ? "Allowed" : "Not allowed"],
    ["Created", formatDate(pocket.created_at)],
  ];
  return (
    <>
      <PageHeader
        title={pocket.name}
        action={<PocketActions pocket={pocket} pockets={pockets} unassigned={position.unassigned} isPocketPage />}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section aria-label="Pocket summary" className="space-y-5 rounded-2xl bg-card p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-sm text-muted-foreground">Available</h2>
              <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums wrap-anywhere">
                {formatPeso(pocket.balance)}
              </p>
            </div>
            <PocketIcon pocket={pocket} />
          </div>
          {pocket.target_amount && (
            <AmountProgress label="Target" amount={Math.max(pocket.balance, 0)} target={pocket.target_amount} />
          )}
          {pocket.description && (
            <p className="text-sm wrap-anywhere whitespace-pre-line text-muted-foreground">{pocket.description}</p>
          )}
          <dl className="divide-y border-t text-sm">
            {facts.map(([term, value]) => (
              <div key={term} className="flex justify-between gap-4 py-2.5 last:pb-0">
                <dt className="text-muted-foreground">{term}</dt>
                <dd className="text-right font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <div className="space-y-5">
          <FilterForm label="Filter activity">
            <ChoiceField
              name="show"
              label="Show"
              hideLabel
              defaultValue={filters.show}
              choices={[
                { value: "all", label: "All" },
                { value: "spending", label: "Spending" },
                { value: "moves", label: "Money moved" },
              ]}
            />
          </FilterForm>
          <DashboardSection title="Activity">
            {activity.length > 0 ? (
              <PocketActivityList activity={activity} />
            ) : (
              <EmptyState icon={ArrowLeftRight} {...empty[filters.show]} />
            )}
          </DashboardSection>
          <Pagination
            page={filters.page}
            total={total}
            pathname={`/pockets/${pocket.id}`}
            params={{ show: filters.show }}
          />
        </div>
      </div>
    </>
  );
}
