import { BellOff, SlidersHorizontal } from "lucide-react";
import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { FilterForm } from "@/components/filter-form";
import { ActionForm } from "@/components/form/action-form";
import { ChoiceField } from "@/components/form/choice-field";
import { PageHeader } from "@/components/layout/page-header";
import { ListSkeleton } from "@/components/list-skeleton";
import { Pagination } from "@/components/pagination";
import { buttonVariants } from "@/components/ui/button";
import { markAllAsRead } from "@/features/notifications/actions";
import { NotificationList } from "@/features/notifications/components/notification-list";
import { getNotifications, getUnreadCount } from "@/features/notifications/data";
import { groupByDay } from "@/features/notifications/groups";
import { notificationFilterSchema } from "@/features/notifications/schemas";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications"
        description="What happened in your records and your Shared Spaces."
        action={
          <div className="flex flex-wrap items-start gap-2">
            <Suspense>
              <MarkAllAsRead />
            </Suspense>
            <Link href="/notifications/settings" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
              <SlidersHorizontal aria-hidden="true" />
              Choices
            </Link>
          </div>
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
  await io();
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
          <NotificationList days={groupByDay(notifications)} />
        ) : (
          <EmptyState
            icon={BellOff}
            title={show === "unread" ? "Nothing unread" : "No notifications yet"}
            description="Budget alerts, goal milestones, recurring transactions and news from your Shared Spaces show up here."
          />
        )}
      </section>
      <Pagination page={page} total={total} pathname="/notifications" params={{ show }} />
    </>
  );
}
