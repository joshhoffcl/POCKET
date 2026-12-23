"use client";

import { X } from "lucide-react";
import { ActionMenu } from "@/components/action-menu";
import { DialogForm } from "@/components/form/dialog-form";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { cancelSettlement } from "../shared-actions";

export function CancelSettlement({ id, label }: { id: string; label: string }) {
  const dialog = useDialog("cancel");
  return (
    <>
      <ActionMenu
        label={label}
        actions={[{ label: "Cancel settlement", icon: X, onSelect: () => dialog.show("cancel") }]}
      />
      <Dialog
        open={dialog.open}
        onOpenChange={dialog.setOpen}
        title="Cancel this settlement?"
        description="The amount is owed again. The settlement stays in the list, marked as cancelled."
        isConfirmation
      >
        <DialogForm
          key={dialog.key}
          action={cancelSettlement}
          submitLabel="Cancel settlement"
          pendingLabel="Cancelling…"
          cancelLabel="Keep it"
          onClose={dialog.close}
        >
          <input type="hidden" name="id" value={id} />
        </DialogForm>
      </Dialog>
    </>
  );
}
