import type { Metadata } from "next";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { ListSkeleton } from "@/components/list-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { logout } from "@/features/auth/actions";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { requireUser } from "@/features/auth/session";
import { InvitationResponse } from "@/features/spaces/components/invitation-response";
import { SpaceIcon } from "@/features/spaces/components/space-icon";
import { previewInvitation } from "@/features/spaces/data";
import { roleSummaries, spaceTypes } from "@/features/spaces/schemas";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

/** The address holds the token, so it must not travel to other sites. */
export const metadata: Metadata = {
  title: "Invitation",
  referrer: "same-origin",
  robots: { index: false, follow: false },
};

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Invitation params={params} />
    </Suspense>
  );
}

async function Invitation({ params }: Pick<PageProps<"/invite/[token]">, "params">) {
  const { token } = await params;
  const [user, invitation] = await Promise.all([requireUser(), previewInvitation(token)]);
  const toSpaces = (
    <Link href="/spaces" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-5")}>
      Go to Shared Spaces
    </Link>
  );

  if (!invitation) {
    return (
      <Message title="This link doesn’t work" action={toSpaces}>
        It may be incomplete, or a newer link has replaced it. Ask whoever invited you for a new one.
      </Message>
    );
  }
  if (invitation.state === "other_account") {
    return (
      <Message
        title="This invitation is for another account"
        action={
          <form action={logout}>
            <LogoutButton />
          </form>
        }
      >
        You’re logged in as {user.email}. Log out, open the link again, then log in with the address it was sent to.
      </Message>
    );
  }

  const { space_name: name, invited_by_name: inviter } = invitation;
  switch (invitation.state) {
    case "pending":
      return (
        <section className="mx-auto max-w-md space-y-6 rounded-2xl bg-card p-6 sm:p-8">
          <SpaceIcon type={invitation.space_type} />
          <PageHeader
            title={`Join ${name}?`}
            description={`${inviter} invited you to this ${spaceTypes[invitation.space_type].toLowerCase()} space.`}
          />
          <dl className="divide-y border-y text-sm">
            {[
              ["Your role", `${invitation.role[0].toUpperCase()}${invitation.role.slice(1)}`],
              ["What you can do", roleSummaries[invitation.role]],
              ["Expires", formatDate(invitation.expires_at)],
            ].map(([term, value]) => (
              <div key={term} className="flex justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">{term}</dt>
                <dd className="text-right font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm text-muted-foreground">
            People in the space see your name and photo. Your own transactions, goals, budgets and pockets stay private.
          </p>
          <InvitationResponse id={invitation.id} name={name} />
        </section>
      );
    case "accepted":
      return (
        <Message
          title="You already used this invitation"
          action={
            <Link href={`/spaces/${invitation.space_id}`} className={cn(buttonVariants(), "h-11 px-5")}>
              Open {name}
            </Link>
          }
        >
          Each link works once.
        </Message>
      );
    case "declined":
      return (
        <Message title="You declined this invitation" action={toSpaces}>
          If you change your mind, ask {inviter} for a new link to {name}.
        </Message>
      );
    case "expired":
      return (
        <Message title="This invitation has expired" action={toSpaces}>
          Ask {inviter} for a new link to {name}.
        </Message>
      );
    case "cancelled":
      return (
        <Message title="This invitation was cancelled" action={toSpaces}>
          Ask {inviter} if you still want to join {name}.
        </Message>
      );
    case "archived":
      return (
        <Message title={`${name} is archived`} action={toSpaces}>
          Nobody can join it until its owner restores it.
        </Message>
      );
  }
}

function Message({ title, children, action }: { title: string; children: ReactNode; action: ReactNode }) {
  return (
    <section className="mx-auto max-w-md space-y-5 rounded-2xl bg-card p-6 sm:p-8">
      <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">{title}</h1>
      <p className="text-sm wrap-anywhere text-muted-foreground">{children}</p>
      {action}
    </section>
  );
}
