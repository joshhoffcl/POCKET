"use client";

import { UserPlus } from "lucide-react";
import { useState } from "react";
import { ActionForm } from "@/components/form/action-form";
import { SelectField } from "@/components/form/select-field";
import { TextField } from "@/components/form/text-field";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { inviteMember } from "../member-actions";
import type { SpaceSummary } from "../types";
import { InvitationLink } from "./invitation-link";
import { roleOptions } from "./role-options";

export function InviteButton({ space }: { space: SpaceSummary }) {
  const dialog = useDialog("invite");
  return (
    <>
      <Button className="h-11 px-4" onClick={() => dialog.show("invite")}>
        <UserPlus aria-hidden="true" />
        Invite
      </Button>
      <Dialog
        open={dialog.open}
        onOpenChange={dialog.setOpen}
        title={`Invite someone to ${space.name}`}
        description="They need a POCKET account with the address you enter."
      >
        <InviteForm key={dialog.key} space={space} onClose={dialog.close} />
      </Dialog>
    </>
  );
}

function InviteForm({ space, onClose }: { space: SpaceSummary; onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [link, setLink] = useState<string>();
  if (link) return <InvitationLink email={email.trim()} link={link} onClose={onClose} />;
  return (
    <ActionForm
      action={inviteMember}
      submitLabel="Create invitation link"
      pendingLabel="Creating…"
      onCancel={onClose}
      onSuccess={(state) => setLink(state.values?.link)}
    >
      <input type="hidden" name="spaceId" value={space.id} />
      <TextField
        type="email"
        name="email"
        label="Email"
        autoComplete="off"
        maxLength={254}
        onChange={(event) => setEmail(event.target.value)}
      />
      <SelectField name="role" label="Role" options={roleOptions(space.my_role)} defaultValue="member" />
    </ActionForm>
  );
}
