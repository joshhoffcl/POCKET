import { Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { DashboardSection } from "@/components/dashboard-section";
import { ActionForm } from "@/components/form/action-form";
import { TextField } from "@/components/form/text-field";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { legal } from "@/config/legal";
import { DeleteAccount } from "@/features/account/components/delete-account";
import { getSpacesToHandOver } from "@/features/account/data";
import { deleteAllChats } from "@/features/ai/actions";
import { AiChoices } from "@/features/ai/components/ai-choices";
import { getAllowedAi, getChats } from "@/features/ai/data";
import { logout, requestOwnPasswordReset } from "@/features/auth/actions";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { textLink } from "@/features/auth/components/text-link";
import { Install } from "@/features/offline/components/install";
import { updateProfile } from "@/features/profile/actions";
import { PhotoForm } from "@/features/profile/components/photo-form";
import { getProfile } from "@/features/profile/get-profile";
import { formatMonth } from "@/lib/dates";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const [profile, allowed, chats, spacesToHandOver] = await Promise.all([
    getProfile(),
    getAllowedAi(),
    getChats(),
    getSpacesToHandOver(),
  ]);
  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader title="Settings" description={`Using POCKET since ${formatMonth(profile.joinedAt)}`} />
      <DashboardSection title="Profile">
        <PhotoForm name={profile.fullName} photoUrl={profile.photoUrl} />
        <ActionForm
          action={updateProfile}
          submitLabel="Save name"
          pendingLabel="Saving…"
          className="mt-6"
          buttonClassName="w-full sm:w-auto"
        >
          <TextField name="fullName" label="Full name" autoComplete="name" defaultValue={profile.fullName} />
        </ActionForm>
        <dl className="mt-6 border-t pt-5 text-sm">
          <dt className="font-medium">Email</dt>
          <dd className="mt-1 wrap-anywhere text-muted-foreground">{profile.email}</dd>
        </dl>
      </DashboardSection>
      <DashboardSection title="Password">
        <p className="text-sm text-muted-foreground">
          To change it, open the link we email you. This keeps your account safe if someone else is using this device.
        </p>
        <ActionForm
          action={requestOwnPasswordReset}
          submitLabel="Email me a reset link"
          pendingLabel="Sending…"
          variant="outline"
          className="mt-4"
          buttonClassName="w-full sm:w-auto"
        />
      </DashboardSection>
      <div id="ai" className="scroll-mt-5">
        <DashboardSection title="AI features">
          <AiChoices allowed={allowed} submitLabel="Save AI choices" />
          {chats.length > 0 && (
            <ActionForm
              action={deleteAllChats}
              submitLabel="Delete all my chats"
              pendingLabel="Deleting…"
              variant="outline"
              className="mt-6 border-t pt-5"
              buttonClassName="w-full sm:w-auto"
            >
              <p className="text-sm text-muted-foreground">
                Deleting your chats with the assistant can’t be undone. Your financial records stay as they are.
              </p>
            </ActionForm>
          )}
        </DashboardSection>
      </div>

      <DashboardSection title="Install POCKET">
        <Install />
      </DashboardSection>
      <DashboardSection title="Your data">
        <p className="text-sm text-muted-foreground">
          Get one file with everything you stored: your records, your part of Shared Spaces and your chats. It opens in any
          text editor. Photos aren’t in it, so save those from their own pages.
        </p>
        <a href="/settings/export" download className={cn(buttonVariants({ variant: "outline" }), "mt-4 h-11 w-full px-5 sm:w-auto")}>
          <Download aria-hidden="true" />
          Download my data
        </a>
      </DashboardSection>
      <DashboardSection title="Help and legal">
        <ul className="space-y-1 text-sm">
          {legal.contactEmail && (
            <li>
              <a href={`mailto:${legal.contactEmail}`} className={textLink}>
                Write to us
              </a>
            </li>
          )}
          <li>
            <Link href="/privacy" className={textLink}>
              Privacy policy
            </Link>
          </li>
          <li>
            <Link href="/terms" className={textLink}>
              Terms of use
            </Link>
          </li>
        </ul>
        <p className="mt-3 text-sm text-muted-foreground">
          POCKET adds up what you write down. It isn’t connected to your bank or e-wallet, so its balances can differ from
          what you really have, and it never holds or moves money.
        </p>
      </DashboardSection>
      <DashboardSection title="Delete account">
        <DeleteAccount spacesToHandOver={spacesToHandOver} />
      </DashboardSection>
      <form action={logout}>
        <LogoutButton />
      </form>
    </div>
  );
}
