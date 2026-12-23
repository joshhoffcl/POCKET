import { HandCoins, SearchX } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardSection } from "@/components/dashboard-section";
import { EmptyState } from "@/components/empty-state";
import { FilterForm } from "@/components/filter-form";
import { ChoiceField } from "@/components/form/choice-field";
import { ListSkeleton } from "@/components/list-skeleton";
import { Pagination } from "@/components/pagination";
import { getPeople, requireSpace } from "@/features/spaces/data";
import { DebtList } from "@/features/transactions/components/debt-list";
import { SharedTransactionList } from "@/features/transactions/components/shared-transaction-list";
import { splitFilterSchema } from "@/features/transactions/schemas";
import { getDebts, getSharedTransactions } from "@/features/transactions/shared-data";

export const metadata: Metadata = { title: "Expense splitting" };

export default function SplitsPage(props: PageProps<"/spaces/[id]/splits">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Splits {...props} />
    </Suspense>
  );
}

async function Splits({ params, searchParams }: PageProps<"/spaces/[id]/splits">) {
  const space = await requireSpace(params);
  const filters = splitFilterSchema.parse(await searchParams);
  const [debts, { transactions, total }, people] = await Promise.all([
    getDebts(space.id),
    getSharedTransactions(space.id, filters),
    getPeople(space.id),
  ]);
  const { page, status } = filters;
  return (
    <>
      <DashboardSection title="Who owes whom">
        {debts.length > 0 ? (
          <DebtList debts={debts} people={people} currency={space.currency} />
        ) : (
          <EmptyState
            icon={HandCoins}
            title="Everyone is settled up"
            description="When a split expense is recorded, what people owe each other adds up here."
          />
        )}
      </DashboardSection>
      <FilterForm label="Filter split expenses" className="max-w-sm">
        <ChoiceField
          name="status"
          label="Status"
          hideLabel
          defaultValue={status}
          choices={[
            { value: "unsettled", label: "To settle" },
            { value: "settled", label: "Settled" },
          ]}
        />
      </FilterForm>
      <DashboardSection title="Split expenses">
        {transactions.length > 0 ? (
          <SharedTransactionList transactions={transactions} people={people} space={space} />
        ) : (
          <EmptyState
            icon={SearchX}
            title={status === "unsettled" ? "Nothing to settle" : "Nothing settled yet"}
            description={
              status === "unsettled"
                ? "Split an expense when you add it, or edit one that is already here."
                : "An expense moves here once everyone has settled their share."
            }
          />
        )}
      </DashboardSection>
      <Pagination page={page} total={total} pathname={`/spaces/${space.id}/splits`} params={{ status }} />
    </>
  );
}
