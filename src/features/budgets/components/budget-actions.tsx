"use client";

import { Archive, ArchiveRestore, CalendarPlus, Pencil, Trash2 } from "lucide-react";
import { ActionMenu } from "@/components/action-menu";
import { DialogForm } from "@/components/form/dialog-form";
import { Dialog, useDialog } from "@/components/ui/dialog";
import type { SpaceSummary } from "@/features/spaces/types";
import type { Category } from "@/features/transactions/types";
import { archiveBudget, deleteBudget, restoreBudget } from "../actions";
import { archiveSharedBudget, restoreSharedBudget } from "../shared-actions";
import type { BudgetSummary } from "../types";
import { BudgetForm } from "./budget-form";

type Kind = "edit" | "next" | "archive" | "restore" | "delete";

const confirmations = {
  archive: {
    title: "Archive this budget?",
    description: "It stops tracking this spending limit. The transactions stay, and you can restore it at any time.",
    action: archiveBudget,
    submitLabel: "Archive budget",
    pendingLabel: "Archiving…",
  },
  restore: {
    title: "Restore this budget?",
    description: "It tracks this category again for the same dates.",
    action: restoreBudget,
    submitLabel: "Restore budget",
    pendingLabel: "Restoring…",
  },
  delete: {
    title: "Delete this budget?",
    description: "Only the limit goes. Every transaction it measured stays. This can’t be undone.",
    action: deleteBudget,
    submitLabel: "Delete budget",
    pendingLabel: "Deleting…",
  },
};

/** A space's budgets can't be deleted, only archived, so everyone keeps the record. */
const sharedActions = { archive: archiveSharedBudget, restore: restoreSharedBudget, delete: undefined };

export function BudgetActions({
  budget,
  categories,
  space,
}: {
  budget: BudgetSummary;
  categories: Category[];
  space?: Pick<SpaceSummary, "id" | "currency">;
}) {
  const dialog = useDialog<Kind>("edit");
  const { kind, show, close } = dialog;
  const unit = { weekly: "week", monthly: "month", custom: "period" }[budget.period];
  const isConfirmation = kind === "archive" || kind === "restore" || kind === "delete";
  const heading = isConfirmation
    ? confirmations[kind]
    : { title: kind === "edit" ? "Edit budget" : `Budget for the next ${unit}`, description: undefined };

  return (
    <>
      <ActionMenu
        label={budget.name}
        actions={[
          ...(budget.status === "archived"
            ? [{ label: "Restore", icon: ArchiveRestore, onSelect: () => show("restore") }]
            : [
                { label: "Edit", icon: Pencil, onSelect: () => show("edit") },
                { label: `Set up next ${unit}`, icon: CalendarPlus, onSelect: () => show("next") },
                { label: "Archive", icon: Archive, onSelect: () => show("archive") },
              ]),
          ...(space ? [] : [{ label: "Delete", icon: Trash2, onSelect: () => show("delete") }]),
        ]}
      />
      <Dialog
        open={dialog.open}
        onOpenChange={dialog.setOpen}
        title={heading.title}
        description={heading.description}
        isConfirmation={isConfirmation}
      >
        {isConfirmation ? (
          <DialogForm
            key={dialog.key}
            action={(space && sharedActions[kind]) || confirmations[kind].action}
            submitLabel={confirmations[kind].submitLabel}
            pendingLabel={confirmations[kind].pendingLabel}
            onClose={close}
          >
            <input type="hidden" name="id" value={budget.id} />
          </DialogForm>
        ) : (
          <BudgetForm
            key={dialog.key}
            {...(kind === "edit" ? { budget } : { copyFrom: budget })}
            categories={categories}
            space={space}
            onClose={close}
          />
        )}
      </Dialog>
    </>
  );
}
