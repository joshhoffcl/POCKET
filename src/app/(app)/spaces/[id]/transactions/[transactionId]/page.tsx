import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { DashboardSection } from "@/components/dashboard-section";
import { ListSkeleton } from "@/components/list-skeleton";
import { ActivityList } from "@/features/spaces/components/activity-list";
import { getPeople, getRecordActivity, requireSpace } from "@/features/spaces/data";
import { nameOf } from "@/features/spaces/people";
import { permissions } from "@/features/spaces/permissions";
import { SettlementList } from "@/features/transactions/components/settlement-list";
import { SharedTransactionActions } from "@/features/transactions/components/shared-transaction-actions";
import { splitStatus } from "@/features/transactions/components/shared-transaction-list";
import { SplitList } from "@/features/transactions/components/split-list";
import { getCategories } from "@/features/transactions/data";
import { getSettlements, getSharedTransaction, getSplit } from "@/features/transactions/shared-data";
import { splitMethods } from "@/features/transactions/split";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { recordId } from "@/lib/validation";

export const metadata: Metadata = { title: "Shared transaction" };

export default function SharedTransactionPage({ params }: PageProps<"/spaces/[id]/transactions/[transactionId]">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <TransactionDetails params={params} />
    </Suspense>
  );
}

async function TransactionDetails({
  params,
}: Pick<PageProps<"/spaces/[id]/transactions/[transactionId]">, "params">) {
  const space = await requireSpace(params);
  const id = recordId.safeParse((await params).transactionId);
  if (!id.success) notFound();
  const [transaction, split, settlements, activity, people, categories] = await Promise.all([
    getSharedTransaction(space.id, id.data),
    getSplit(id.data),
    getSettlements(id.data),
    getRecordActivity(space.id, id.data),
    getPeople(space.id),
    getCategories(),
  ]);
  if (!transaction) notFound();

  const isMine = people.get(transaction.created_by ?? "")?.isMe ?? false;
  const { canManage, canRecord } = permissions(space);
  const canEdit = !transaction.voided_at && (canManage || (canRecord && isMine));
  const facts = [
    ["Type", transaction.type === "income" ? "Income" : "Expense"],
    ["Category", transaction.category_name],
    ["Date", formatDate(transaction.occurred_on)],
    [transaction.type === "income" ? "Received by" : "Paid by", nameOf(people, transaction.paid_by)],
    ["Recorded by", nameOf(people, transaction.created_by)],
    [
      "Status",
      transaction.voided_at
        ? `Voided ${formatDateTime(transaction.voided_at)}`
        : (splitStatus(transaction, space) ?? "Not split"),
    ],
  ];
  return (
    <>
      <div className="space-y-2">
        <BackLink href={`/spaces/${space.id}/transactions`}>All shared transactions</BackLink>
        <div className="flex items-start justify-between gap-4">
          <h2 className="min-w-0 pt-2 text-xl font-semibold tracking-tight wrap-anywhere">{transaction.title}</h2>
          {canEdit && (
            <SharedTransactionActions
              transaction={transaction}
              space={space}
              people={[...people.values()]}
              categories={categories}
            />
          )}
        </div>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section aria-label="Details" className="space-y-5 rounded-2xl bg-card p-5 sm:p-6">
          <p className="text-3xl font-semibold tracking-tight tabular-nums wrap-anywhere">
            {formatMoney(transaction.amount, space.currency)}
          </p>
          {[transaction.description, transaction.notes].filter(Boolean).map((text, index) => (
            <p key={index} className="text-sm wrap-anywhere whitespace-pre-line text-muted-foreground">
              {text}
            </p>
          ))}
          <dl className="divide-y border-t text-sm">
            {facts.map(([term, value]) => (
              <div key={term} className="flex justify-between gap-4 py-2.5 last:pb-0">
                <dt className="shrink-0 text-muted-foreground">{term}</dt>
                <dd className="min-w-0 text-right font-medium wrap-anywhere tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <div className="space-y-5">
          {transaction.split_method && (
            <DashboardSection
              title="Split"
              action={<p className="text-sm text-muted-foreground">{splitMethods[transaction.split_method]}</p>}
            >
              <SplitList transaction={transaction} split={split} people={people} space={space} />
            </DashboardSection>
          )}
          {settlements.length > 0 && (
            <DashboardSection title="Settlements">
              <SettlementList settlements={settlements} people={people} space={space} />
            </DashboardSection>
          )}
          <DashboardSection title="History">
            <ActivityList activity={activity} people={people} currency={space.currency} />
          </DashboardSection>
        </div>
      </div>
    </>
  );
}
