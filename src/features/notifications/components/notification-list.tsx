"use client";

import {
  ArrowLeftRight,
  CircleCheck,
  Gauge,
  HandCoins,
  type LucideIcon,
  MailOpen,
  PiggyBank,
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
import type { Notification, NotificationType } from "../types";

/** Each kind's icon, and the part of the space it opens. Null when the reader can't open the space. */
const kinds: Record<NotificationType, [LucideIcon, ((entityId: string | null) => string) | null]> = {
  invitation_received: [MailOpen, null],
  removed_from_space: [UserMinus, null],
  invitation_accepted: [UserCheck, () => "/members"],
  member_joined: [UserPlus, () => "/members"],
  member_removed: [UserMinus, () => "/members"],
  contribution_recorded: [PiggyBank, (goal) => `/goals/${goal}`],
  goal_completed: [CircleCheck, (goal) => `/goals/${goal}`],
  transaction_created: [ArrowLeftRight, (transaction) => `/transactions/${transaction}`],
  split_updated: [Split, (transaction) => `/transactions/${transaction}`],
  settlement_recorded: [HandCoins, (transaction) => `/transactions/${transaction}`],
  budget_near_limit: [Gauge, () => "/budgets"],
  budget_over_limit: [Gauge, () => "/budgets"],
};

/** Opening a notification marks it as read. */
export function NotificationList({ notifications }: { notifications: Notification[] }) {
  return (
    <ul className="divide-y">
      {notifications.map(({ id, type, space_id, entity_id, text, amount, read_at, created_at, shared_spaces: space }) => {
        const [icon, pathOf] = kinds[type];
        const isUnread = read_at === null;
        return (
          <li key={id}>
            <Link
              // Without a page of its own it opens the list of spaces, which has the invitations too.
              href={pathOf ? `/spaces/${space_id}${pathOf(entity_id)}` : "/spaces"}
              onClick={isUnread ? () => startTransition(() => markAsRead(id)) : undefined}
              className="flex items-start gap-3 rounded-lg px-5 py-3.5 transition-colors hover:bg-muted sm:px-6"
            >
              <RoundIcon icon={icon} className="size-10" />
              <span className="min-w-0 flex-1 text-sm">
                <span className={cn("flex items-baseline justify-between gap-4", isUnread && "font-semibold")}>
                  <span className="min-w-0 wrap-anywhere">{text}</span>
                  {amount !== null && space && (
                    <span className="shrink-0 tabular-nums">{formatMoney(amount, space.currency)}</span>
                  )}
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
          </li>
        );
      })}
    </ul>
  );
}
