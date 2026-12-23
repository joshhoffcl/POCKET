"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import type { PocketOption } from "@/features/pockets/types";
import type { Category } from "../types";
import { TransactionForm } from "./transaction-form";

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
          <TransactionForm key={dialog.key} {...options} onClose={dialog.close} />
        </Dialog>
      )}
    </>
  );
}
