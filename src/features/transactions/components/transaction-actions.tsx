"use client";

import { Ban, History, Pencil, ReceiptText } from "lucide-react";
import { useRouter } from "next/navigation";
import { ActionMenu } from "@/components/action-menu";
import { DialogForm } from "@/components/form/dialog-form";
import { Dialog, useDialog } from "@/components/ui/dialog";
import type { PocketOption } from "@/features/pockets/types";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatPeso } from "@/lib/money";
import { voidTransaction } from "../actions";
import { type PaymentMethod, paymentMethods } from "../schemas";
import type { Category, TransactionRecord } from "../types";
import { TransactionForm } from "./transaction-form";

export function TransactionActions({
  transaction,
  categories,
  pockets,
}: {
  transaction: TransactionRecord;
  categories: Category[];
  pockets: PocketOption[];
}) {
  const router = useRouter();
  const dialog = useDialog<"edit" | "history" | "void">("edit");
  const isVoided = transaction.voided_at !== null;
  const hasChanges = transaction.changes.length > 0;
  const receipt = transaction.receipts.at(0);
  if (isVoided && !hasChanges && !receipt) return null;

  const headings = {
    edit: { title: "Edit transaction", description: "Earlier versions are kept in its edit history." },
    history: { title: "Edit history", description: transaction.title },
    void: {
      title: "Void this transaction?",
      description: `${formatPeso(transaction.amount)} for “${transaction.title}” stops counting toward your totals, budgets and pockets. It stays in the list, marked as voided. This can’t be undone.`,
    },
  };

  return (
    <>
      <ActionMenu
        label={`${transaction.title}, ${formatPeso(transaction.amount)}`}
        actions={[
          ...(isVoided ? [] : [{ label: "Edit", icon: Pencil, onSelect: () => dialog.show("edit") }]),
          ...(receipt
            ? [
                {
                  label: "View receipt",
                  icon: ReceiptText,
                  onSelect: () => router.push(`/transactions/receipts/${receipt.id}`),
                },
              ]
            : []),
          ...(hasChanges ? [{ label: "Edit history", icon: History, onSelect: () => dialog.show("history") }] : []),
          ...(isVoided ? [] : [{ label: "Void", icon: Ban, onSelect: () => dialog.show("void") }]),
        ]}
      />
      <Dialog
        open={dialog.open}
        onOpenChange={dialog.setOpen}
        isConfirmation={dialog.kind === "void"}
        {...headings[dialog.kind]}
      >
        {dialog.kind === "edit" ? (
          <TransactionForm
            key={dialog.key}
            transaction={transaction}
            categories={categories}
            pockets={pockets}
            onClose={dialog.close}
          />
        ) : dialog.kind === "history" ? (
          <ChangeList transaction={transaction} categories={categories} pockets={pockets} />
        ) : (
          <DialogForm
            key={dialog.key}
            action={voidTransaction}
            submitLabel="Void transaction"
            pendingLabel="Voiding…"
            onClose={dialog.close}
          >
            <input type="hidden" name="id" value={transaction.id} />
          </DialogForm>
        )}
      </Dialog>
    </>
  );
}

function ChangeList({
  transaction,
  categories,
  pockets,
}: {
  transaction: TransactionRecord;
  categories: Category[];
  pockets: PocketOption[];
}) {
  const fields: Record<string, [label: string, show: (value: never) => string]> = {
    type: ["Type", (value: string) => (value === "income" ? "Income" : "Expense")],
    title: ["Description", String],
    amount: ["Amount", (value: number) => formatPeso(value)],
    category_id: ["Category", (value: string) => categories.find((category) => category.id === value)?.name ?? "Unknown"],
    occurred_on: ["Date", (value: string) => formatDate(value)],
    payment_method: ["Payment method", (value: PaymentMethod) => paymentMethods[value]],
    pocket_id: ["Pocket", (value: string) => pockets.find((pocket) => pocket.id === value)?.name ?? "Unknown"],
    notes: ["Notes", String],
  };
  return (
    <ol className="divide-y">
      {transaction.changes.map((change) => (
        <li key={change.id} className="space-y-2 py-4 first:pt-0 last:pb-0">
          <p className="text-[0.8125rem] text-muted-foreground">{formatDateTime(change.created_at)}</p>
          <dl className="space-y-1.5 text-sm">
            {Object.entries(change.changes).map(([column, { from, to }]) => {
              const [label, show] = fields[column] ?? [column, String];
              const text = (value: unknown) => (value === null || value === "" ? "not set" : show(value as never));
              return (
                <div key={column} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="wrap-anywhere">
                    <span className="sr-only">from </span>
                    <span className="text-muted-foreground">{text(from)}</span>
                    <span aria-hidden="true"> → </span>
                    <span className="sr-only"> to </span>
                    <span className="font-medium">{text(to)}</span>
                  </dd>
                </div>
              );
            })}
          </dl>
        </li>
      ))}
    </ol>
  );
}
