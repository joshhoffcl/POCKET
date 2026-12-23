import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardSection } from "@/components/dashboard-section";
import { ListSkeleton } from "@/components/list-skeleton";

import { InvitationList } from "@/features/spaces/components/invitation-list";
import { InviteButton } from "@/features/spaces/components/invite-button";
import { MemberList } from "@/features/spaces/components/member-list";
import { getInvitations, getPeople, requireSpace } from "@/features/spaces/data";
import { permissions } from "@/features/spaces/permissions";

export const metadata: Metadata = { title: "Space members" };

export default function SpaceMembersPage({ params }: PageProps<"/spaces/[id]/members">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Members params={params} />
    </Suspense>
  );
}

async function Members({ params }: Pick<PageProps<"/spaces/[id]/members">, "params">) {
  const space = await requireSpace(params);
  const [byId, invitations] = await Promise.all([getPeople(space.id), getInvitations(space.id)]);
  const { canManage } = permissions(space);
  const people = [...byId.values()];
  const past = people.filter((person) => person.status !== "active");
  return (
    <>
      <DashboardSection title="Members" action={canManage && <InviteButton space={space} />}>
        <MemberList people={people.filter((person) => person.status === "active")} space={space} />
      </DashboardSection>
      {canManage && invitations.length > 0 && (
        <DashboardSection title="Pending invitations">
          <InvitationList invitations={invitations} space={space} now={new Date().toISOString()} />
        </DashboardSection>
      )}
      {past.length > 0 && (
        <DashboardSection title="No longer in this space">
          <MemberList people={past} />
        </DashboardSection>
      )}
    </>
  );
}
