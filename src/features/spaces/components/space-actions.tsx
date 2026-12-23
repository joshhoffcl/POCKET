"use client";

import { Archive, ArchiveRestore, Settings } from "lucide-react";
import { ActionMenu, type MenuAction } from "@/components/action-menu";
import { DialogForm } from "@/components/form/dialog-form";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { archiveSpace, restoreSpace } from "../actions";
import { permissions } from "../permissions";
import type { SpaceWithCover } from "../types";
import { SpaceForm } from "./space-form";

const confirmations = {
  archive: {
    title: "Archive this space?",
    description:
      "Everyone can still open it and read its history, but nothing in it can change. You can restore it at any time.",
    action: archiveSpace,
    submitLabel: "Archive space",
    pendingLabel: "Archiving…",
  },
  restore: {
    title: "Restore this space?",
    description: "Its members can record and edit again, with the same roles as before.",
    action: restoreSpace,
    submitLabel: "Restore space",
    pendingLabel: "Restoring…",
  },
};

/** What the signed-in user can do to the space itself. Nothing at all for members and viewers. */
export function SpaceActions({ space }: { space: SpaceWithCover }) {
  const dialog = useDialog<"settings" | "archive" | "restore">("settings");
  const { isOwner, canManage } = permissions(space);

  const actions: MenuAction[] = [
    ...(canManage ? [{ label: "Settings", icon: Settings, onSelect: () => dialog.show("settings") }] : []),
    ...(isOwner && canManage ? [{ label: "Archive", icon: Archive, onSelect: () => dialog.show("archive") }] : []),
    ...(isOwner && !canManage ? [{ label: "Restore", icon: ArchiveRestore, onSelect: () => dialog.show("restore") }] : []),
  ];
  if (actions.length === 0) return null;

  const confirmation = dialog.kind === "settings" ? null : confirmations[dialog.kind];
  return (
    <>
      <ActionMenu label={space.name} actions={actions} />
      <Dialog
        open={dialog.open}
        onOpenChange={dialog.setOpen}
        title={confirmation?.title ?? "Space settings"}
        description={confirmation?.description}
        isConfirmation={confirmation !== null}
      >
        {confirmation ? (
          <DialogForm
            key={dialog.key}
            action={confirmation.action}
            submitLabel={confirmation.submitLabel}
            pendingLabel={confirmation.pendingLabel}
            onClose={dialog.close}
          >
            <input type="hidden" name="id" value={space.id} />
          </DialogForm>
        ) : (
          <SpaceForm key={dialog.key} space={space} onClose={dialog.close} />
        )}
      </Dialog>
    </>
  );
}
