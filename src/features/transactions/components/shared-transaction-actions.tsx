"use client";

import { Ban, Pencil } from "lucide-react";
import type { ComponentProps } from "react";
import { ActionMenu } from "@/components/action-menu";
import { DialogForm } from "@/components/form/dialog-form";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { formatMoney } from "@/lib/money";
import { voidSharedTransaction } from "../shared-actions";
import type { SharedTransaction } from "../types";
import { SharedTransactionForm } from "./shared-transaction-form";

/** Edit and void, for whoever recorded the transaction, owners and admins. */
export function SharedTransactionActions({
  transaction,
  ...props
}: Omit<ComponentProps<typeof SharedTransactionForm>, "onClose"> & { transaction: SharedTransaction }) {
  const dialog = useDialog<"edit" | "void">("edit");
  const amount = formatMoney(transaction.amount, props.space.currency);
  const isVoiding = dialog.kind === "void";
  return (
    <>
      <ActionMenu
        label={`${transaction.title}, ${amount}`}
        actions={[
          { label: "Edit", icon: Pencil, onSelect: () => dialog.show("edit") },
          { label: "Void", icon: Ban, onSelect: () => dialog.show("void") },
        ]}
      />
      <Dialog
        open={dialog.open}
        onOpenChange={dialog.setOpen}
        isConfirmation={isVoiding}
        title={isVoiding ? "Void this transaction?" : "Edit transaction"}
        description={
          isVoiding
            ? `${amount} for “${transaction.title}” stops counting toward the space’s totals and budgets, and nobody owes a share of it. It stays in the list, marked as voided. This can’t be undone.`
            : "Everyone in the space can see what changed in its history."
        }
      >
        {isVoiding ? (
          <DialogForm
            key={dialog.key}
            action={voidSharedTransaction}
            submitLabel="Void transaction"
            pendingLabel="Voiding…"
            onClose={dialog.close}
          >
            <input type="hidden" name="id" value={transaction.id} />
          </DialogForm>
        ) : (
          <SharedTransactionForm key={dialog.key} transaction={transaction} {...props} onClose={dialog.close} />
        )}
      </Dialog>
    </>
  );
}
