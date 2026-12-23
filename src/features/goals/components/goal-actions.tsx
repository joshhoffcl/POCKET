"use client";

import { Archive, ArchiveRestore, Minus, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { ActionMenu, type MenuAction } from "@/components/action-menu";
import { DialogForm } from "@/components/form/dialog-form";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { archiveGoal, deleteGoal, restoreGoal } from "../actions";
import type { GoalWithCover } from "../types";
import { GoalEntryForm } from "./goal-entry-form";
import { GoalForm } from "./goal-form";

type Kind = "deposit" | "withdrawal" | "edit" | "archive" | "restore" | "delete";

const confirmations = {
  archive: {
    title: "Archive this goal?",
    description:
      "It leaves your active goals and your tracked savings. Its history stays, and you can restore it at any time.",
    action: archiveGoal,
    submitLabel: "Archive goal",
    pendingLabel: "Archiving…",
  },
  restore: {
    title: "Restore this goal?",
    description: "It counts toward your tracked savings again, with its history as you left it.",
    action: restoreGoal,
    submitLabel: "Restore goal",
    pendingLabel: "Restoring…",
  },
  delete: {
    title: "Delete this goal?",
    description: "It has no contributions, so no money history is lost. This can’t be undone.",
    action: deleteGoal,
    submitLabel: "Delete goal",
    pendingLabel: "Deleting…",
  },
};

/** Everything a person can do to a goal. On the goal's own page the two main actions are buttons. */
export function GoalActions({ goal, isGoalPage = false }: { goal: GoalWithCover; isGoalPage?: boolean }) {
  const dialog = useDialog<Kind>("edit");
  const router = useRouter();
  const { kind, show, close } = dialog;
  const isArchived = goal.status === "archived";

  const moneyActions: MenuAction[] = [
    { label: "Deposit", icon: Plus, onSelect: () => show("deposit") },
    { label: "Withdraw", icon: Minus, onSelect: () => show("withdrawal") },
  ];
  const actions: MenuAction[] = [
    ...(isArchived || isGoalPage ? [] : moneyActions),
    ...(isArchived
      ? [{ label: "Restore", icon: ArchiveRestore, onSelect: () => show("restore") }]
      : [
          { label: "Edit", icon: Pencil, onSelect: () => show("edit") },
          { label: "Archive", icon: Archive, onSelect: () => show("archive") },
        ]),
    ...(goal.entry_count === 0 ? [{ label: "Delete", icon: Trash2, onSelect: () => show("delete") }] : []),
  ];

  const isConfirmation = kind === "archive" || kind === "restore" || kind === "delete";
  const heading = isConfirmation
    ? confirmations[kind]
    : {
        title: { deposit: `Deposit to ${goal.name}`, withdrawal: `Withdraw from ${goal.name}`, edit: "Edit goal" }[kind],
        description: undefined,
      };

  return (
    <div className="flex shrink-0 items-center gap-2">
      {isGoalPage && !isArchived && (
        <>
          <Button className="h-11 px-4" onClick={() => show("deposit")}>
            <Plus aria-hidden="true" />
            Deposit
          </Button>
          <Button variant="outline" className="h-11 px-4" onClick={() => show("withdrawal")}>
            <Minus aria-hidden="true" />
            Withdraw
          </Button>
        </>
      )}
      <ActionMenu label={goal.name} actions={actions} />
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
            action={confirmations[kind].action}
            submitLabel={confirmations[kind].submitLabel}
            pendingLabel={confirmations[kind].pendingLabel}
            onClose={close}
            onSaved={() => {
              if (kind === "delete" && isGoalPage) router.replace("/goals");
            }}
          >
            <input type="hidden" name="id" value={goal.id} />
            {isGoalPage && <input type="hidden" name="leaving" value="1" />}
          </DialogForm>
        ) : kind === "edit" ? (
          <GoalForm key={dialog.key} goal={goal} onClose={close} />
        ) : (
          <GoalEntryForm key={dialog.key} goal={goal} type={kind} onClose={close} />
        )}
      </Dialog>
    </div>
  );
}
