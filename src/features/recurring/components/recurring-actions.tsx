"use client";

import { Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { startTransition } from "react";
import { ActionMenu } from "@/components/action-menu";
import { DialogForm } from "@/components/form/dialog-form";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { announce } from "@/lib/connection";
import { formatPeso } from "@/lib/money";
import { deleteRecurring, pauseRecurring } from "../actions";
import type { RecurringTransaction } from "../types";
import { RecurringForm, type RecurringOptions } from "./recurring-form";

/** Without options it renders as it will look, but disabled, for use as a loading state. */
export function NewRecurringButton({ options }: { options?: RecurringOptions }) {
  const dialog = useDialog("new");
  return (
    <>
      <Button className="h-11 px-4" disabled={!options} onClick={() => dialog.show("new")}>
        <Plus aria-hidden="true" />
        Plan a transaction
      </Button>
      {options && (
        <Dialog open={dialog.open} onOpenChange={dialog.setOpen} title="Plan a recurring transaction">
          <RecurringForm key={dialog.key} {...options} onClose={dialog.close} />
        </Dialog>
      )}
    </>
  );
}

export function RecurringActions({ plan, options }: { plan: RecurringTransaction; options: RecurringOptions }) {
  const dialog = useDialog<"edit" | "delete">("edit");
  const isPaused = plan.paused_at !== null;
  const pause = () => startTransition(() => announce(pauseRecurring(plan.id, !isPaused)));
  const headings = {
    edit: { title: "Edit recurring transaction", description: "What was already recorded stays as it is." },
    delete: {
      title: "Delete this recurring transaction?",
      description: `“${plan.title}” stops coming back, and days that still wait for you go with it. Transactions you already recorded stay. This can’t be undone.`,
    },
  };
  return (
    <>
      <ActionMenu
        label={`${plan.title}, ${formatPeso(plan.amount)}`}
        actions={[
          { label: "Edit", icon: Pencil, onSelect: () => dialog.show("edit") },
          ...(plan.next_on || isPaused
            ? [{ label: isPaused ? "Resume" : "Pause", icon: isPaused ? Play : Pause, onSelect: pause }]
            : []),
          { label: "Delete", icon: Trash2, onSelect: () => dialog.show("delete") },
        ]}
      />
      <Dialog
        open={dialog.open}
        onOpenChange={dialog.setOpen}
        isConfirmation={dialog.kind === "delete"}
        {...headings[dialog.kind]}
      >
        {dialog.kind === "edit" ? (
          <RecurringForm key={dialog.key} plan={plan} {...options} onClose={dialog.close} />
        ) : (
          <DialogForm
            key={dialog.key}
            action={deleteRecurring}
            submitLabel="Delete"
            pendingLabel="Deleting…"
            onClose={dialog.close}
          >
            <input type="hidden" name="id" value={plan.id} />
          </DialogForm>
        )}
      </Dialog>
    </>
  );
}
