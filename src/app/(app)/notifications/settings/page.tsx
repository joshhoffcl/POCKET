import type { Metadata } from "next";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { ListSkeleton } from "@/components/list-skeleton";
import { NotificationChoices } from "@/features/notifications/components/notification-choices";
import { getNotificationChoices } from "@/features/notifications/data";

export const metadata: Metadata = { title: "Notification choices" };

export default function NotificationSettingsPage() {
  return (
    <div className="max-w-2xl space-y-5">
      <BackLink href="/notifications">Notifications</BackLink>
      <PageHeader title="Notification choices" description="What POCKET tells you about. Everything stays inside the app." />
      <Suspense fallback={<ListSkeleton />}>
        <Choices />
      </Suspense>
    </div>
  );
}

async function Choices() {
  const { topics, summaries } = await getNotificationChoices();
  return (
    <div className="rounded-2xl bg-card p-5 sm:p-6">
      <NotificationChoices chosen={topics} summaries={summaries} />
    </div>
  );
}
