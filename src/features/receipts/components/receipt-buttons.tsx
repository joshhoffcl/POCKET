"use client";

import { LoaderCircle, ScanText, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { DialogForm } from "@/components/form/dialog-form";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { announce } from "@/lib/connection";
import { deleteReceipt, readReceipt } from "../actions";

/** Fills the form in again, so it replaces what was typed there. */
export function ReadButton({ id, isRead }: { id: string; isRead: boolean }) {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      className="h-11 px-4"
      disabled={isPending}
      onClick={() => startTransition(() => announce(readReceipt(id)))}
    >
      {isPending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <ScanText aria-hidden="true" />}
      {isPending ? "Reading…" : isRead ? "Read again" : "Read receipt"}
    </Button>
  );
}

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
            : "The photo and what was read from it are gone for good. Nothing was recorded from it."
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
