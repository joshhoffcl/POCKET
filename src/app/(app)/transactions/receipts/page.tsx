import { ChevronRight, ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { DashboardSection } from "@/components/dashboard-section";
import { EmptyState } from "@/components/empty-state";
import { RoundIcon } from "@/components/item-icon";
import { PageHeader } from "@/components/layout/page-header";
import { ListSkeleton } from "@/components/list-skeleton";
import { Pagination } from "@/components/pagination";
import { isAiSetUp } from "@/features/ai/config";
import { getAllowedAi } from "@/features/ai/data";
import { ReceiptScanner } from "@/features/receipts/components/receipt-scanner";
import { getSavedReceipts, getWaitingReceipts } from "@/features/receipts/data";
import type { Receipt } from "@/features/receipts/types";
import { categoryIcon } from "@/features/transactions/category-icon";
import { formatDate } from "@/lib/dates";
import { formatPeso } from "@/lib/money";
import { pageNumber } from "@/lib/validation";

export const metadata: Metadata = { title: "Receipts" };

export default function ReceiptsPage({ searchParams }: PageProps<"/transactions/receipts">) {
  return (
    <div className="space-y-5">
      <BackLink href="/transactions">Transactions</BackLink>
      <PageHeader title="Receipts" description="Turn a photo into an expense, after you’ve checked it." />
      <Suspense fallback={<ListSkeleton />}>
        <Receipts searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Receipts({ searchParams }: Pick<PageProps<"/transactions/receipts">, "searchParams">) {
  const page = pageNumber.parse((await searchParams).page);
  const [allowed, waiting, { receipts, total }] = await Promise.all([
    getAllowedAi(),
    getWaitingReceipts(),
    getSavedReceipts(page),
  ]);
  return (
    <>
      <DashboardSection title="Scan a receipt">
        <ReceiptScanner canRead={isAiSetUp() && allowed.has("receipts")} isAiSetUp={isAiSetUp()} />
      </DashboardSection>
      {waiting.length > 0 && (
        <DashboardSection title="Waiting for you to check">
          <p className="mb-4 text-sm text-muted-foreground">These don’t count toward anything until you save them.</p>
          <ReceiptList receipts={waiting} />
        </DashboardSection>
      )}
      <DashboardSection title="Saved receipts">
        {receipts.length > 0 ? (
          <ReceiptList receipts={receipts} />
        ) : (
          <EmptyState
            icon={ReceiptText}
            title="No saved receipts yet"
            description="Receipts you save as an expense are kept here with their photo."
          />
        )}
      </DashboardSection>
      <Pagination page={page} total={total} pathname="/transactions/receipts" />
    </>
  );
}

function ReceiptList({ receipts }: { receipts: Receipt[] }) {
  return (
    <ul className="divide-y">
      {receipts.map(({ id, created_at, reading, transaction }) => (
        <li key={id} className="py-1 first:pt-0 last:pb-0">
          <Link
            href={`/transactions/receipts/${id}`}
            className="-mx-2 flex min-h-14 items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-muted"
          >
            <RoundIcon icon={transaction ? categoryIcon(transaction.category.icon) : ReceiptText} className="size-10" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium wrap-anywhere">
                {transaction?.title ?? (reading?.merchant || "Receipt without details")}
              </span>
              <span className="block text-[0.8125rem] text-muted-foreground">
                {transaction
                  ? `${formatPeso(transaction.amount)} · ${formatDate(transaction.occurred_on)}${transaction.voided_at ? " · Voided" : ""}`
                  : `Uploaded ${formatDate(created_at)}`}
              </span>
            </span>
            <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
