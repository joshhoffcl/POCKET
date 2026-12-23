"use client";

import { Crown, LogOut, UserCog, UserMinus } from "lucide-react";
import { ActionMenu, type MenuAction } from "@/components/action-menu";
import { DialogForm } from "@/components/form/dialog-form";
import { SelectField } from "@/components/form/select-field";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { changeRole, endMembership, transferOwnership } from "../member-actions";
import { permissions } from "../permissions";
import type { SpacePerson, SpaceSummary } from "../types";
import { roleOptions } from "./role-options";

type Kind = "role" | "owner" | "remove" | "leave";

/** What the signed-in user can do about one person. The database checks the same rules again. */
export function MemberActions({ person, space }: { person: SpacePerson; space: SpaceSummary }) {
  const dialog = useDialog<Kind>("role");
  const { isOwner, canManage } = permissions(space);
  const { kind, show, close } = dialog;
  const name = person.full_name;

  // The owner manages everyone else. Admins manage members and viewers.
  const hasPower = canManage && !person.isMe && person.role !== "owner" && (isOwner || person.role !== "admin");
  const actions: MenuAction[] = [
    ...(hasPower ? [{ label: "Change role", icon: UserCog, onSelect: () => show("role") }] : []),
    ...(hasPower && isOwner ? [{ label: "Make owner", icon: Crown, onSelect: () => show("owner") }] : []),
    ...(hasPower ? [{ label: "Remove", icon: UserMinus, onSelect: () => show("remove") }] : []),
    ...(person.isMe && !isOwner ? [{ label: "Leave space", icon: LogOut, onSelect: () => show("leave") }] : []),
  ];
  if (actions.length === 0) return null;

  const dialogs = {
    role: {
      title: `Change ${name}’s role`,
      description: undefined,
      action: changeRole,
      submitLabel: "Change role",
      pendingLabel: "Saving…",
    },
    owner: {
      title: `Make ${name} the owner?`,
      description: "They get full control of this space, and only they can give it back. You stay on as an admin.",
      action: transferOwnership,
      submitLabel: "Make owner",
      pendingLabel: "Saving…",
    },
    remove: {
      title: `Remove ${name}?`,
      description: "They lose access straight away. Everything they recorded stays, with their name on it.",
      action: endMembership,
      submitLabel: "Remove member",
      pendingLabel: "Removing…",
    },
    leave: {
      title: `Leave ${space.name}?`,
      description: "You lose access straight away, and need a new invitation to come back. Your records stay in the space.",
      action: endMembership,
      submitLabel: "Leave space",
      pendingLabel: "Leaving…",
    },
  };
  const { title, description, ...form } = dialogs[kind];
  return (
    <>
      <ActionMenu label={person.isMe ? "your membership" : name} actions={actions} />
      <Dialog
        open={dialog.open}
        onOpenChange={dialog.setOpen}
        title={title}
        description={description}
        isConfirmation={kind !== "role"}
      >
        <DialogForm key={dialog.key} {...form} onClose={close}>
          <input type="hidden" name="spaceId" value={space.id} />
          <input type="hidden" name="memberId" value={person.user_id} />
          {kind === "role" && (
            <SelectField name="role" label="Role" options={roleOptions(space.my_role)} defaultValue={person.role} />
          )}
        </DialogForm>
      </Dialog>
    </>
  );
}
