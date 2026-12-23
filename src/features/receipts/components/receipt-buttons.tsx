"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { DialogForm } from "@/components/form/dialog-form";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { deleteReceipt } from "../actions";

export function DeleteReceiptButton({ id, isSaved }: { id: string; isSaved: boolean }) {
  const dialog = useDialog("delete");
  const router = useRouter();
  return (
    <>
      <Button variant="ghost" className="h-11 px-4 text-muted-foreground" onClick={() => dialog.show("delete")}>
        <Trash2 aria-hidden="true" />
        Delete receipt
      </Button>
      <Dialog
        open={dialog.open}
        onOpenChange={dialog.setOpen}
        title="Delete this receipt?"
        description={
          isSaved
            ? "The photo and its details are gone for good. The expense you recorded from it stays."
            : "The photo is gone for good. Nothing was recorded from it."
        }
        isConfirmation
      >
        <DialogForm
          key={dialog.key}
          action={deleteReceipt}
          submitLabel="Delete receipt"
          pendingLabel="Deleting…"
          onClose={dialog.close}
          onSaved={() => router.push("/transactions/receipts")}
        >
          <input type="hidden" name="id" value={id} />
        </DialogForm>
      </Dialog>
    </>
  );
}
