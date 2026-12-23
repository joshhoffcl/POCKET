import type { Metadata } from "next";
import { DashboardSection } from "@/components/dashboard-section";
import { ActionForm } from "@/components/form/action-form";
import { TextField } from "@/components/form/text-field";
import { PageHeader } from "@/components/layout/page-header";
import { logout, requestOwnPasswordReset } from "@/features/auth/actions";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { updateProfile } from "@/features/profile/actions";
import { PhotoForm } from "@/features/profile/components/photo-form";
import { getProfile } from "@/features/profile/get-profile";
import { formatMonth } from "@/lib/dates";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const profile = await getProfile();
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
      <form action={logout}>
        <LogoutButton />
      </form>
    </div>
  );
}
