"use client";

import {
  ArrowLeftRight,
  CalendarCheck,
  CalendarClock,
  ChartNoAxesColumn,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  Flag,
  Gauge,
  HandCoins,
  type LucideIcon,
  MailOpen,
  PiggyBank,
  ScanText,
  Split,
  UserCheck,
  UserMinus,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { startTransition } from "react";
import { RoundIcon } from "@/components/item-icon";
import { formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { markAsRead } from "../actions";
import type { Day } from "../groups";
import { notificationPath } from "../links";
import type { Notification, NotificationType } from "../types";

/** Each kind's icon, and what several of them are called together. */
const kinds: Record<NotificationType, [LucideIcon, many: string]> = {
  invitation_received: [MailOpen, "invitations"],
  removed_from_space: [UserMinus, "removals"],
  invitation_accepted: [UserCheck, "accepted invitations"],
  member_joined: [UserPlus, "new members"],
  member_removed: [UserMinus, "members who left"],
  contribution_recorded: [PiggyBank, "contributions"],
  goal_completed: [CircleCheck, "goals reached"],
  goal_milestone: [Flag, "goal milestones"],
  goal_deadline: [CalendarClock, "target dates coming up"],
  transaction_created: [ArrowLeftRight, "new transactions"],
  split_assigned: [Split, "expenses split with you"],
  split_updated: [Split, "changed splits"],
  settlement_recorded: [HandCoins, "settlements"],
  budget_near_limit: [Gauge, "budget alerts"],
  budget_over_limit: [Gauge, "budget alerts"],
  recurring_upcoming: [CalendarClock, "recurring transactions coming up"],
  recurring_due: [CalendarClock, "recurring transactions waiting for you"],
  recurring_recorded: [CalendarCheck, "transactions recorded automatically"],
  recurring_failed: [CircleAlert, "recurring transactions that weren’t recorded"],
  savings_reminder: [PiggyBank, "savings reminders"],
  receipt_read: [ScanText, "receipts read"],
  summary_money: [ChartNoAxesColumn, "summaries"],
  summary_commitments: [ChartNoAxesColumn, "summaries"],
  summary_goals: [ChartNoAxesColumn, "summaries"],
};

const rowStyle = "flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-muted sm:px-6";

/** Under a heading for each day. Three or more in a row of one kind fold into one line. */
export function NotificationList({ days }: { days: Day[] }) {
  return days.map(({ day, label, groups }) => (
    <section key={day} aria-label={label}>
      <h2 className="px-5 pt-4 pb-1 text-[0.8125rem] font-medium text-muted-foreground sm:px-6">{label}</h2>
      <ul className="divide-y">
        {groups.map((group) => (
          <li key={group[0].id}>{group.length > 1 ? <Group notifications={group} /> : <Row notification={group[0]} />}</li>
        ))}
      </ul>
    </section>
  ));
}

function Group({ notifications }: { notifications: Notification[] }) {
  const { type, shared_spaces: space } = notifications[0];
  const [icon, many] = kinds[type];
  const unread = notifications.filter(({ read_at }) => read_at === null).length;
  return (
    <details className="group">
      <summary className={cn(rowStyle, "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
        <RoundIcon icon={icon} className="size-10" />
        <span className="min-w-0 flex-1 text-sm">
          <span className={cn("block wrap-anywhere", unread > 0 && "font-semibold")}>
            {notifications.length} {many}
          </span>
          <span className="block text-[0.8125rem] wrap-anywhere text-muted-foreground">
            {space && `${space.name} · `}
            {unread > 0 ? `${unread} unread` : "All read"}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <ul className="divide-y border-t">
        {notifications.map((notification) => (
          <li key={notification.id}>
            <Row notification={notification} />
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Opening a notification marks it as read. */
function Row({ notification }: { notification: Notification }) {
  const { id, type, space_id, text, amount, read_at, created_at, shared_spaces: space } = notification;
  const isUnread = read_at === null;
  // Someone who can't see the space isn't shown an amount without its currency.
  const currency = space_id === null ? "PHP" : space?.currency;
  return (
    <Link
      href={notificationPath(notification)}
      onClick={isUnread ? () => startTransition(() => markAsRead(id).catch(() => {})) : undefined}
      className={rowStyle}
    >
      <RoundIcon icon={kinds[type][0]} className="size-10" />
      <span className="min-w-0 flex-1 text-sm">
        <span className={cn("flex items-baseline justify-between gap-4", isUnread && "font-semibold")}>
          <span className="min-w-0 wrap-anywhere">{text}</span>
          {amount !== null && currency && <span className="shrink-0 tabular-nums">{formatMoney(amount, currency)}</span>}
        </span>
        <span className="block text-[0.8125rem] wrap-anywhere text-muted-foreground">
          {space && `${space.name} · `}
          <time dateTime={created_at}>{formatDateTime(created_at)}</time>
        </span>
      </span>
      <span className="mt-1.5 size-2 shrink-0">
        {isUnread && (
          <span className="block size-2 rounded-full bg-primary">
            <span className="sr-only">Unread</span>
          </span>
        )}
      </span>
    </Link>
  );
}
