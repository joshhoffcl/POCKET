import { formatDate, today } from "../../lib/dates.ts";
import type { Notification } from "./types.ts";

/** From this many in a row on, one line stands for them until it is opened. */
const MANY = 3;

export type Day = { day: string; label: string; groups: Notification[][] };

/**
 * Splits a list, newest first, into days. Inside a day, three or more in a row of one kind from one space
 * become one group. The order never changes.
 */
export function groupByDay(notifications: Notification[], now = today()): Day[] {
  const days: Day[] = [];
  for (const one of notifications) {
    const day = today(new Date(one.created_at));
    if (days.at(-1)?.day !== day) days.push({ day, label: day === now ? "Today" : formatDate(day), groups: [] });
    const { groups } = days.at(-1)!;
    const last = groups.at(-1);
    if (last && last[0].type === one.type && last[0].space_id === one.space_id) last.push(one);
    else groups.push([one]);
  }
  return days.map((day) => ({
    ...day,
    groups: day.groups.flatMap((group) => (group.length < MANY ? group.map((one) => [one]) : [group])),
  }));
}
