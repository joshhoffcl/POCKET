import { LedgerRow } from "@/components/ledger-row";
import type { PocketOption } from "@/features/pockets/types";
import { formatDate, formatDateTime } from "@/lib/dates";
import { categoryIcon } from "../category-icon";
import { paymentMethods } from "../schemas";
import type { Category, TransactionRecord } from "../types";
import { TransactionActions } from "./transaction-actions";

/** The full list, with actions. */
export function TransactionHistory({
  transactions,
  categories,
  pockets,
}: {
  transactions: TransactionRecord[];
  categories: Category[];
  pockets: PocketOption[];
}) {
  return (
    <ul className="divide-y">
      {transactions.map((transaction) => (
        <LedgerRow
          key={transaction.id}
          icon={categoryIcon(transaction.category.icon)}
          title={transaction.title}
          details={
            <>
              {transaction.category.name} ·{" "}
              <time dateTime={transaction.occurred_on}>{formatDate(transaction.occurred_on)}</time>
              {transaction.payment_method && ` · ${paymentMethods[transaction.payment_method]}`}
              {transaction.pocket && ` · ${transaction.type === "income" ? "Into" : "From"} ${transaction.pocket.name}`}
            </>
          }
          note={transaction.notes}
          recorded={`${transaction.recurring_occurrences.at(0)?.is_automatic ? "Recorded automatically" : "Added"} ${formatDateTime(transaction.created_at)}${transaction.changes.length > 0 ? " · Edited" : ""}`}
          cancelled={transaction.voided_at && `Voided ${formatDateTime(transaction.voided_at)}`}
          amount={transaction.type === "income" ? transaction.amount : -transaction.amount}
        >
          <TransactionActions transaction={transaction} categories={categories} pockets={pockets} />
        </LedgerRow>
      ))}
    </ul>
  );
}
