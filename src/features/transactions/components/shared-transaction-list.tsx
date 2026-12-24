import Link from "next/link";
import { LedgerRow } from "@/components/ledger-row";
import { nameOf } from "@/features/spaces/people";
import type { SpacePerson, SpaceSummary } from "@/features/spaces/types";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { categoryIcon } from "../category-icon";
import type { SharedTransaction } from "../types";

/** Each row leads to the transaction's own page, which has the split, the history and the actions. */
export function SharedTransactionList({
  transactions,
  people,
  space,
}: {
  transactions: SharedTransaction[];
  people: Map<string, SpacePerson>;
  space: Pick<SpaceSummary, "id" | "currency">;
}) {
  return (
    <ul className="divide-y">
      {transactions.map((transaction) => (
        <LedgerRow
          key={transaction.id}
          icon={categoryIcon(transaction.category_icon)}
          title={
            <Link
              href={`/spaces/${space.id}/transactions/${transaction.id}`}
              className="py-3 underline-offset-4 hover:underline"
            >
              {transaction.title}
            </Link>
          }
          details={
            <>
              {transaction.category_name} ·{" "}
              <time dateTime={transaction.occurred_on}>{formatDate(transaction.occurred_on)}</time> ·{" "}
              {transaction.type === "income" ? "Received by" : "Paid by"} {lowerYou(nameOf(people, transaction.paid_by))}
            </>
          }
          recorded={splitStatus(transaction, space)}
          cancelled={transaction.voided_at && `Voided ${formatDateTime(transaction.voided_at)}`}
          amount={transaction.type === "income" ? transaction.amount : -transaction.amount}
          currency={space.currency}
        />
      ))}
    </ul>
  );
}

/** For names in the middle of a sentence. */
export const lowerYou = (name: string) => (name === "You" ? "you" : name);

export function splitStatus(transaction: SharedTransaction, { currency }: Pick<SpaceSummary, "currency">) {
  if (transaction.status === "settled") return "Split, all settled";
  if (transaction.status === "unsettled") return `Split, ${formatMoney(transaction.outstanding, currency)} to settle`;
}
