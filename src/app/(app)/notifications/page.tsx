import { BellOff } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { FilterForm } from "@/components/filter-form";
import { ActionForm } from "@/components/form/action-form";
import { ChoiceField } from "@/components/form/choice-field";
import { PageHeader } from "@/components/layout/page-header";
import { ListSkeleton } from "@/components/list-skeleton";
import { Pagination } from "@/components/pagination";
import { markAllAsRead } from "@/features/notifications/actions";
import { NotificationList } from "@/features/notifications/components/notification-list";
import { getNotifications, getUnreadCount } from "@/features/notifications/data";
import { notificationFilterSchema } from "@/features/notifications/schemas";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications"
        description="What other people did in your Shared Spaces."
        action={
          <Suspense>
            <MarkAllAsRead />
          </Suspense>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <Notifications searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MarkAllAsRead() {
  if ((await getUnreadCount()) === 0) return null;
  return (
    <ActionForm
      action={markAllAsRead}
      submitLabel="Mark all as read"
      pendingLabel="Marking…"
      variant="outline"
      buttonClassName=""
    />
  );
}

async function Notifications({ searchParams }: Pick<PageProps<"/notifications">, "searchParams">) {
  const { show, page } = notificationFilterSchema.parse(await searchParams);
  const { notifications, total } = await getNotifications({ show, page });
  return (
    <>
      <FilterForm label="Filter notifications" className="max-w-xs">
        <ChoiceField
          name="show"
          label="Show"
          hideLabel
          defaultValue={show}
          choices={[
            { value: "all", label: "All" },
            { value: "unread", label: "Unread" },
          ]}
        />
      </FilterForm>
      <section aria-label="Notifications" className="overflow-hidden rounded-2xl bg-card py-1.5">
        {notifications.length > 0 ? (
          <NotificationList notifications={notifications} />
        ) : (
          <EmptyState
            icon={BellOff}
            title={show === "unread" ? "Nothing unread" : "No notifications yet"}
            description="Invitations, shared expenses, contributions, settlements and budget alerts show up here."
          />
        )}
      </section>
      <Pagination page={page} total={total} pathname="/notifications" params={{ show }} />
    </>
  );
}
