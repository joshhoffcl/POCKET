"use client";

import { Link2, X } from "lucide-react";
import { useState } from "react";
import { ActionMenu } from "@/components/action-menu";
import { ActionForm } from "@/components/form/action-form";
import { DialogForm } from "@/components/form/dialog-form";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { formatDate } from "@/lib/dates";
import { cancelInvitation, renewInvitation } from "../member-actions";
import { spaceRoles } from "../schemas";
import type { SpaceInvitation, SpaceSummary } from "../types";
import { InvitationLink } from "./invitation-link";

export function InvitationList({
  invitations,
  space,
  now,
}: {
  invitations: SpaceInvitation[];
  space: SpaceSummary;
  now: string;
}) {
  return (
    <ul className="divide-y">
      {invitations.map((invitation) => {
        const isExpired = new Date(invitation.expires_at) <= new Date(now);
        return (
          <li key={invitation.id} className="flex items-center gap-3 py-3.5 first:pt-0 last:pb-0">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium wrap-anywhere">{invitation.email}</p>
              <p className="text-[0.8125rem] text-muted-foreground">
                {isExpired ? "Expired" : "Expires"} {formatDate(invitation.expires_at)}
              </p>
            </div>
            <p className="shrink-0 text-sm text-muted-foreground">{spaceRoles[invitation.role]}</p>
            <div className="-my-2 -mr-2 w-11 shrink-0">
              {(space.my_role === "owner" || invitation.role !== "admin") && <InvitationActions invitation={invitation} />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function InvitationActions({ invitation }: { invitation: SpaceInvitation }) {
  const dialog = useDialog<"renew" | "cancel">("renew");
  const isRenewing = dialog.kind === "renew";
  return (
    <>
      <ActionMenu
        label={`the invitation to ${invitation.email}`}
        actions={[
          { label: "New link", icon: Link2, onSelect: () => dialog.show("renew") },
          { label: "Cancel invitation", icon: X, onSelect: () => dialog.show("cancel") },
        ]}
      />
      <Dialog
        open={dialog.open}
        onOpenChange={dialog.setOpen}
        title={isRenewing ? `New link for ${invitation.email}` : "Cancel this invitation?"}
        description={isRenewing ? undefined : `The link you shared with ${invitation.email} stops working.`}
        isConfirmation={!isRenewing}
      >
        {isRenewing ? (
          <RenewForm key={dialog.key} invitation={invitation} onClose={dialog.close} />
        ) : (
          <DialogForm
            key={dialog.key}
            action={cancelInvitation}
            submitLabel="Cancel invitation"
            pendingLabel="Cancelling…"
            cancelLabel="Keep it"
            onClose={dialog.close}
          >
            <input type="hidden" name="id" value={invitation.id} />
          </DialogForm>
        )}
      </Dialog>
    </>
  );
}

function RenewForm({ invitation, onClose }: { invitation: SpaceInvitation; onClose: () => void }) {
  const [link, setLink] = useState<string>();
  if (link) return <InvitationLink email={invitation.email} link={link} onClose={onClose} />;
  return (
    <ActionForm
      action={renewInvitation}
      submitLabel="Create new link"
      pendingLabel="Creating…"
      onCancel={onClose}
      onSuccess={(state) => setLink(state.values?.link)}
    >
      <p className="text-sm text-muted-foreground">The link you shared before stops working, and the 7 days start again.</p>
      <input type="hidden" name="id" value={invitation.id} />
    </ActionForm>
  );
}
