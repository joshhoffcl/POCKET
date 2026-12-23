import { addDays, addMonths, lastDayOfMonth } from "../../lib/dates.ts";
import { daysBetween } from "./period.ts";

export type Frequency = "day" | "week" | "month";

/** The day after `count` steps. The 31st becomes the last day of a shorter month. */
export function stepsAfter(day: string, count: number, every: Frequency): string {
  if (every !== "month") return addDays(day, count * (every === "day" ? 1 : 7));
  const month = addMonths(day.slice(0, 7), count);
  const last = lastDayOfMonth(month);
  const same = month + day.slice(7);
  return same > last ? last : same;
}

/** When saving `amount` every day, week or month fills what is left. Null after more than 50 years. */
export function reachTarget(remaining: number, amount: number, every: Frequency, today: string) {
  if (amount <= 0) return null;
  const count = Math.ceil(remaining / amount);
  if (count > { day: 18_262, week: 2_609, month: 600 }[every]) return null;
  return { count, day: stepsAfter(today, count, every) };
}

/** The smallest equal amount that fills what is left by `deadline`. Null when no full step fits before it. */
export function neededBy(remaining: number, deadline: string, every: Frequency, today: string): number | null {
  let count = Math.floor(daysBetween(today, deadline) / { day: 1, week: 7, month: 28 }[every]);
  while (every === "month" && count > 0 && stepsAfter(today, count, every) > deadline) count--;
  return count > 0 ? Math.ceil(remaining / count) : null;
}

/**
 * What someone recently added on average, withdrawals taken off. It covers the last 90 days, or the days since
 * the first entry when that is shorter, but never fewer than 30: one deposit yesterday isn't a daily habit.
 */
export function recentPace({ net, firstOn, today }: { net: number; firstOn: string | null; today: string }) {
  if (!firstOn || net <= 0) return null;
  const days = Math.min(Math.max(daysBetween(firstOn, today) + 1, 30), 90);
  return { days, perDay: net / days, perMonth: Math.round((net / days) * (365.25 / 12)) };
}

/** When the recent pace fills what is left. Null after more than 50 years. */
export function reachAtPace(remaining: number, perDay: number, today: string): string | null {
  const days = Math.ceil(remaining / perDay);
  return days > 18_262 ? null : addDays(today, days);
}
