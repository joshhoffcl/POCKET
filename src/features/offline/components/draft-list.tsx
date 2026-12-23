"use client";

import { Check, Pencil, RotateCw, Trash2 } from "lucide-react";
import { ActionMenu } from "@/components/action-menu";
import { LedgerRow } from "@/components/ledger-row";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { categoryIcon } from "@/features/transactions/category-icon";
import { TransactionForm } from "@/features/transactions/components/transaction-form";
import { transactionSchema } from "@/features/transactions/schemas";
import { formatDate } from "@/lib/dates";
import { formatPeso } from "@/lib/money";
import { type Account, changeDraft, type Draft, keepDraft, removeDraft } from "../drafts";

/** Transactions that are only on this device, and what can be done with each. */
export function DraftList({ drafts, account }: { drafts: Draft[]; account: Account }) {
  return (
    <ul className="divide-y">
      {drafts.map((draft) => (
        <DraftRow key={draft.id} draft={draft} account={account} />
      ))}
    </ul>
  );
}

function DraftRow({ draft, account: { owner, categories } }: { draft: Draft; account: Account }) {
  const dialog = useDialog<"edit" | "remove">("edit");
  const { data } = transactionSchema.safeParse(draft.values);
  // The date can have passed out of range on a device with a wrong clock. It can still be removed.
  const title = data?.title ?? "This transaction";
  const category = categories.find(({ id }) => id === data?.categoryId);
  const retry = (isAccepted: boolean) => changeDraft(owner, draft.id, { problem: null, canAccept: false, isAccepted });
  const headings = {
    edit: { title: "Edit before it’s saved" },
    remove: { title: "Remove this transaction?", description: `“${title}” was never saved to POCKET, so it’s gone for good.` },
  };
  return (
    <LedgerRow
      icon={categoryIcon(category?.icon ?? "")}
      title={title}
      details={data ? `${category?.name ?? "Category unknown"} · ${formatDate(data.date)}` : "It can’t be read any more."}
      note={draft.problem ?? undefined}
      recorded="Only on this device"
      amount={data ? (data.type === "income" ? data.amount : -data.amount) : 0}
    >
      <ActionMenu
        label={data ? `${title}, ${formatPeso(data.amount)}` : title}
        actions={[
          ...(draft.canAccept ? [{ label: "Save anyway", icon: Check, onSelect: () => retry(true) }] : []),
          ...(draft.problem !== null && !draft.canAccept
            ? [{ label: "Try again", icon: RotateCw, onSelect: () => retry(false) }]
            : []),
          ...(data ? [{ label: "Edit", icon: Pencil, onSelect: () => dialog.show("edit") }] : []),
          { label: "Remove", icon: Trash2, onSelect: () => dialog.show("remove") },
        ]}
      />
      <Dialog
        open={dialog.open}
        onOpenChange={dialog.setOpen}
        isConfirmation={dialog.kind === "remove"}
        {...headings[dialog.kind]}
      >
        {dialog.kind === "remove" ? (
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" className="h-11 px-5" onClick={dialog.close}>
              Cancel
            </Button>
            <Button className="h-11 px-5" onClick={() => removeDraft(owner, draft)}>
              Remove
            </Button>
          </div>
        ) : (
          data && (
            <TransactionForm
              key={dialog.key}
              transaction={{
                id: draft.id,
                type: data.type,
                title: data.title,
                amount: data.amount,
                category_id: data.categoryId,
                occurred_on: data.date,
                payment_method: data.paymentMethod,
                pocket_id: data.pocketId,
                notes: data.notes,
              }}
              action={async (_, formData) => keepDraft(formData)}
              categories={categories}
              pockets={
                data.pocketId ? [{ id: data.pocketId, name: "The pocket you chose", balance: null, archived_at: null }] : []
              }
              onClose={dialog.close}
            />
          )
        )}
      </Dialog>
    </LedgerRow>
  );
}
