"use client";

import { Archive, ArchiveRestore, Minus, Pencil, Plus } from "lucide-react";
import { ActionMenu, type MenuAction } from "@/components/action-menu";
import { DialogForm } from "@/components/form/dialog-form";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { permissions } from "@/features/spaces/permissions";
import type { SpaceSummary } from "@/features/spaces/types";
import { archiveSharedGoal, restoreSharedGoal } from "../shared-actions";
import type { GoalWithCover } from "../types";
import { GoalEntryForm } from "./goal-entry-form";
import { GoalForm } from "./goal-form";

type Kind = "deposit" | "withdrawal" | "edit" | "archive" | "restore";

const confirmations = {
  archive: {
    title: "Archive this goal?",
    description:
      "It leaves the space’s active goals and savings total. Everyone’s contributions stay, and you can restore it at any time.",
    action: archiveSharedGoal,
    submitLabel: "Archive goal",
    pendingLabel: "Archiving…",
  },
  restore: {
    title: "Restore this goal?",
    description: "It counts toward the space’s savings again, with everyone’s contributions as they were.",
    action: restoreSharedGoal,
    submitLabel: "Restore goal",
    pendingLabel: "Restoring…",
  },
};

/** What the signed-in user's role lets them do to a shared goal. Nothing, for viewers and archived spaces. */
export function SharedGoalActions({
  goal,
  space,
  isGoalPage = false,
}: {
  goal: GoalWithCover;
  space: SpaceSummary;
  isGoalPage?: boolean;
}) {
  const dialog = useDialog<Kind>("edit");
  const { kind, show, close } = dialog;
  const { canManage, canRecord } = permissions(space);
  const isArchived = goal.status === "archived";
  const canContribute = canRecord && !isArchived;

  const actions: MenuAction[] = [
    ...(canContribute && !isGoalPage
      ? [
          { label: "Deposit", icon: Plus, onSelect: () => show("deposit") },
          { label: "Withdraw", icon: Minus, onSelect: () => show("withdrawal") },
        ]
      : []),
    ...(canManage && isArchived ? [{ label: "Restore", icon: ArchiveRestore, onSelect: () => show("restore") }] : []),
    ...(canManage && !isArchived
      ? [
          { label: "Edit", icon: Pencil, onSelect: () => show("edit") },
          { label: "Archive", icon: Archive, onSelect: () => show("archive") },
        ]
      : []),
  ];
  if (actions.length === 0 && !canContribute) return null;

  const isConfirmation = kind === "archive" || kind === "restore";
  const heading = isConfirmation
    ? confirmations[kind]
    : {
        title: { deposit: `Deposit to ${goal.name}`, withdrawal: `Withdraw from ${goal.name}`, edit: "Edit goal" }[kind],
        description: undefined,
      };
  return (
    <div className="flex shrink-0 items-center gap-2">
      {isGoalPage && canContribute && (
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
      {actions.length > 0 && <ActionMenu label={goal.name} actions={actions} />}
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
          >
            <input type="hidden" name="id" value={goal.id} />
          </DialogForm>
        ) : kind === "edit" ? (
          <GoalForm key={dialog.key} goal={goal} space={space} onClose={close} />
        ) : (
          <GoalEntryForm key={dialog.key} goal={goal} type={kind} space={space} onClose={close} />
        )}
      </Dialog>
    </div>
  );
}
