"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import type { PocketOption } from "@/features/pockets/types";
import { keepDraft } from "@/features/offline/drafts";
import { isConnectionLoss } from "@/lib/connection";
import type { FormAction } from "@/lib/form-state";
import { addTransaction } from "../actions";
import type { Category } from "../types";
import { TransactionForm } from "./transaction-form";

/** Without a connection it stays on this device. Both use the same id, so nothing is saved twice. */
const addOrKeep: FormAction = async (previous, formData) => {
  if (!navigator.onLine) return keepDraft(formData);
  try {
    return await addTransaction(previous, formData);
  } catch (error) {
    if (!isConnectionLoss(error)) throw error;
    return keepDraft(formData);
  }
};

/** Without options it renders as it will look, but disabled, for use as a loading state. */
export function NewTransactionButton({ options }: { options?: { categories: Category[]; pockets: PocketOption[] } }) {
  const dialog = useDialog("new");
  return (
    <>
      <Button className="h-11 px-4" disabled={!options} onClick={() => dialog.show("new")}>
        <Plus aria-hidden="true" />
        Add transaction
      </Button>
      {options && (
        <Dialog open={dialog.open} onOpenChange={dialog.setOpen} title="Add transaction">
          <TransactionForm key={dialog.key} action={addOrKeep} {...options} onClose={dialog.close} />
        </Dialog>
      )}
    </>
  );
}
