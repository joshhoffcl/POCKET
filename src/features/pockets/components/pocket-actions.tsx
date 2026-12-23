"use client";

import { Archive, ArchiveRestore, ArrowLeftRight, Minus, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { ActionMenu, type MenuAction } from "@/components/action-menu";
import { DialogForm } from "@/components/form/dialog-form";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { archivePocket, deletePocket, restorePocket } from "../actions";
import type { PocketOption, PocketSummary } from "../types";
import { PocketForm } from "./pocket-form";
import { type MoveKind, PocketMoveForm } from "./pocket-move-form";

type Confirmation = "archive" | "restore" | "delete";

const confirmations = {
  archive: {
    title: "Archive this pocket?",
    description:
      "It leaves your pockets, and whatever is in it counts as not in a pocket. Its history stays, and you can restore it at any time.",
    action: archivePocket,
    submitLabel: "Archive pocket",
    pendingLabel: "Archiving…",
  },
  restore: {
    title: "Restore this pocket?",
    description: "It comes back with the balance and history it had.",
    action: restorePocket,
    submitLabel: "Restore pocket",
    pendingLabel: "Restoring…",
  },
  delete: {
    title: "Delete this pocket?",
    description: "No money ever moved through it, so no history is lost. This can’t be undone.",
    action: deletePocket,
    submitLabel: "Delete pocket",
    pendingLabel: "Deleting…",
  },
};

/** Everything a person can do to a pocket. On the pocket's own page the two main actions are buttons. */
export function PocketActions({
  pocket,
  pockets,
  unassigned,
  isPocketPage = false,
}: {
  pocket: PocketSummary;
  pockets: PocketOption[];
  unassigned: number;
  isPocketPage?: boolean;
}) {
  const dialog = useDialog<MoveKind | "edit" | Confirmation>("edit");
  const router = useRouter();
  const { kind, show, close } = dialog;
  const isArchived = pocket.archived_at !== null;
  const otherPockets = pockets.filter((other) => other.id !== pocket.id && other.archived_at === null);
  const canTransfer = otherPockets.length > 0;

  const add: MenuAction = { label: "Add money", icon: Plus, onSelect: () => show("add") };
  const transfer: MenuAction = { label: "Transfer", icon: ArrowLeftRight, onSelect: () => show("transfer") };
  const actions: MenuAction[] = [
    ...(isArchived
      ? [{ label: "Restore", icon: ArchiveRestore, onSelect: () => show("restore") }]
      : [
          ...(isPocketPage ? [] : [add, ...(canTransfer ? [transfer] : [])]),
          { label: "Take money out", icon: Minus, onSelect: () => show("take-out") },
          { label: "Edit", icon: Pencil, onSelect: () => show("edit") },
          { label: "Archive", icon: Archive, onSelect: () => show("archive") },
        ]),
    ...(pocket.has_history ? [] : [{ label: "Delete", icon: Trash2, onSelect: () => show("delete") }]),
  ];

  const isConfirmation = kind === "archive" || kind === "restore" || kind === "delete";
  const heading = isConfirmation
    ? confirmations[kind]
    : {
        title: {
          add: `Add money to ${pocket.name}`,
          "take-out": `Take money out of ${pocket.name}`,
          transfer: `Transfer from ${pocket.name}`,
          edit: "Edit pocket",
        }[kind],
        description: undefined,
      };

  return (
    <div className="flex shrink-0 items-center gap-2">
      {isPocketPage && !isArchived && (
        <>
          <Button className="h-11 px-4" onClick={() => show("add")}>
            <Plus aria-hidden="true" />
            Add money
          </Button>
          {canTransfer && (
            <Button variant="outline" className="h-11 px-4" onClick={() => show("transfer")}>
              <ArrowLeftRight aria-hidden="true" />
              Transfer
            </Button>
          )}
        </>
      )}
      <ActionMenu label={pocket.name} actions={actions} />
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
              if (kind === "delete" && isPocketPage) router.replace("/pockets");
            }}
          >
            <input type="hidden" name="id" value={pocket.id} />
            {isPocketPage && <input type="hidden" name="leaving" value="1" />}
          </DialogForm>
        ) : kind === "edit" ? (
          <PocketForm key={dialog.key} pocket={pocket} onClose={close} />
        ) : (
          <PocketMoveForm
            key={dialog.key}
            pocket={pocket}
            kind={kind}
            otherPockets={otherPockets}
            unassigned={unassigned}
            onClose={close}
          />
        )}
      </Dialog>
    </div>
  );
}
