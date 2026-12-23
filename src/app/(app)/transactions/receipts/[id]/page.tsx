import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { DashboardSection } from "@/components/dashboard-section";
import { PageHeader } from "@/components/layout/page-header";
import { ListSkeleton } from "@/components/list-skeleton";
import { MarkSeen } from "@/features/notifications/components/mark-seen";
import { getUnreadAbout } from "@/features/notifications/data";
import { getPocketOptions } from "@/features/pockets/data";
import { DeleteReceiptButton } from "@/features/receipts/components/receipt-buttons";
import { ReceiptForm } from "@/features/receipts/components/receipt-form";
import { getMatches, getReceipt } from "@/features/receipts/data";
import { describeMatch } from "@/features/receipts/matches";
import { getCategories } from "@/features/transactions/data";
import { formatDate } from "@/lib/dates";
import { formatPeso } from "@/lib/money";
import { recordId } from "@/lib/validation";

export const metadata: Metadata = { title: "Receipt" };

export default function ReceiptPage({ params }: PageProps<"/transactions/receipts/[id]">) {
  return (
    <div className="space-y-5">
      <BackLink href="/transactions/receipts">Receipts</BackLink>
      <Suspense fallback={<ListSkeleton />}>
        <ReceiptDetails params={params} />
      </Suspense>
    </div>
  );
}

async function ReceiptDetails({ params }: Pick<PageProps<"/transactions/receipts/[id]">, "params">) {
  const id = recordId.safeParse((await params).id);
  if (!id.success) notFound();
  const [receipt, unread] = await Promise.all([getReceipt(id.data), getUnreadAbout(id.data)]);
  if (!receipt) notFound();
  const { transaction, photoUrl } = receipt;
  return (
    <>
      <MarkSeen ids={unread} />
      <PageHeader
        title={transaction ? transaction.title : "Fill in this receipt"}
        description={
          transaction
            ? `Saved as an expense${transaction.voided_at ? ", which was voided later" : ""}.`
            : "Nothing is recorded until you save it."
        }
        action={<DeleteReceiptButton id={receipt.id} isSaved={transaction !== null} />}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <DashboardSection
          title="Photo"
          action={
            photoUrl && (
              <a
                href={photoUrl}
                target="_blank"
                rel="noreferrer"
                className="-my-2 rounded-md py-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                Open full size
              </a>
            )
          }
        >
          {photoUrl ? (
            <Image
              src={photoUrl}
              alt="The receipt"
              width={600}
              height={800}
              unoptimized
              loading="eager"
              className="mx-auto max-h-[70dvh] w-auto max-w-full rounded-lg border object-contain"
            />
          ) : (
            <p className="text-sm text-muted-foreground">The photo couldn’t be loaded. Reload the page to try again.</p>
          )}
        </DashboardSection>
        <div className="space-y-5">
          {transaction ? (
            <DashboardSection title="Details">
              <dl className="space-y-2.5 text-sm">
                {[
                  ["Total", formatPeso(transaction.amount)],
                  ["Date", formatDate(transaction.occurred_on)],
                  ["Category", transaction.category.name],
                  ["Tax in the total", receipt.tax === null ? null : formatPeso(receipt.tax)],
                  ["Receipt number", receipt.reference],
                ].map(
                  ([label, value]) =>
                    value && (
                      <div key={label} className="flex justify-between gap-6">
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="text-right font-medium wrap-anywhere tabular-nums">{value}</dd>
                      </div>
                    ),
                )}
              </dl>
            </DashboardSection>
          ) : (
            <FillInReceipt id={receipt.id} />
          )}
        </div>
      </div>
    </>
  );
}

async function FillInReceipt({ id }: { id: string }) {
  const [categories, pockets, matches] = await Promise.all([
    getCategories(),
    getPocketOptions(),
    // Only the photo is known so far. Saving looks again, with everything that was filled in.
    getMatches(id, { merchant: "", amount: null, date: null, reference: "" }),
  ]);
  return (
    <DashboardSection title="Details">
      <ReceiptForm id={id} matches={matches.map(describeMatch)} categories={categories} pockets={pockets} />
    </DashboardSection>
  );
}
