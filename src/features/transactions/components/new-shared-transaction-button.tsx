"use client";

import { Plus } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { SharedTransactionForm } from "./shared-transaction-form";

export function NewSharedTransactionButton(props: Omit<ComponentProps<typeof SharedTransactionForm>, "transaction" | "onClose">) {
  const dialog = useDialog("new");
  return (
    <>
      <Button className="h-11 px-4" onClick={() => dialog.show("new")}>
        <Plus aria-hidden="true" />
        Add transaction
      </Button>
      <Dialog open={dialog.open} onOpenChange={dialog.setOpen} title="Add shared transaction">
        <SharedTransactionForm key={dialog.key} {...props} onClose={dialog.close} />
      </Dialog>
    </>
  );
}
