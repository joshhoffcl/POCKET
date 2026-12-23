import { formatDate } from "@/lib/dates";
import { spaceTypes } from "../schemas";
import type { ReceivedInvitation } from "../types";
import { InvitationResponse } from "./invitation-response";
import { SpaceIcon } from "./space-icon";

/** Invitations sent to the signed-in user's address, wherever the link itself ended up. */
export function MyInvitations({ invitations }: { invitations: ReceivedInvitation[] }) {
  return (
    <ul className="grid gap-4 lg:grid-cols-2">
      {invitations.map((invitation) => (
        <li key={invitation.id} className="flex gap-4 rounded-2xl bg-card p-5">
          <SpaceIcon type={invitation.space_type} />
          <div className="min-w-0 flex-1 space-y-4">
            <div>
              <h3 className="font-medium wrap-anywhere">{invitation.space_name}</h3>
              <p className="text-[0.8125rem] wrap-anywhere text-muted-foreground">
                {invitation.invited_by_name} invited you to this {spaceTypes[invitation.space_type].toLowerCase()} space as{" "}
                {invitation.role === "admin" ? "an" : "a"} {invitation.role}. Expires {formatDate(invitation.expires_at)}.
              </p>
            </div>
            <InvitationResponse id={invitation.id} name={invitation.space_name} />
          </div>
        </li>
      ))}
    </ul>
  );
}
