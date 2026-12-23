import { z } from "zod";
import { addDays, addMonths, formatDate, formatMonth, formatShortDate, monthsToDate, today } from "../../lib/dates.ts";
import { calendarDay } from "../../lib/validation.ts";

/** The first is the default. */
export const periodNames = {
  "this-month": "This month",
  "this-week": "This week",
  "last-month": "Last month",
  "last-3-months": "Last 3 months",
  "last-6-months": "Last 6 months",
  "this-year": "This year",
  custom: "Custom dates",
} as const;

export type PeriodName = keyof typeof periodNames;

/** What one bar in a chart stands for. PostgreSQL's `date_trunc` takes the same words. */
export type Bucket = "day" | "month" | "year";

export type Period = {
  /** First and last day, both included, as YYYY-MM-DD. */
  from: string;
  to: string;
  /** The stretch it is compared with. */
  previousFrom: string;
  previousTo: string;
  bucket: Bucket;
};

/** The period in the URL. Anything that doesn't make sense becomes this month. */
export const periodSchema = z.object({
  period: z.enum(Object.keys(periodNames) as [PeriodName, ...PeriodName[]]).catch("this-month"),
  from: calendarDay.nullable().catch(null).default(null),
  to: calendarDay.nullable().catch(null).default(null),
});
export type PeriodFilters = z.output<typeof periodSchema>;

/** Days are Manila days. Nothing can be recorded in the future, so no period goes past today. */
export function resolvePeriod({ period, from, to }: PeriodFilters, now = today()): Period {
  const month = now.slice(0, 7);
  switch (period) {
    case "this-week": {
      // Weeks start on Monday.
      const monday = addDays(now, -((new Date(now).getUTCDay() + 6) % 7));
      return { from: monday, to: now, previousFrom: addDays(monday, -7), previousTo: addDays(now, -7), bucket: "day" };
    }
    case "last-month":
      return withBucket(monthsToDate(addMonths(month, -1), 1, now));
    case "last-3-months":
      return withBucket(monthsToDate(addMonths(month, -2), 3, now));
    case "last-6-months":
      return withBucket(monthsToDate(addMonths(month, -5), 6, now));
    case "this-year":
      return withBucket(monthsToDate(`${now.slice(0, 4)}-01`, 12, now));
    case "custom":
      if (from && to) return customPeriod(from, to, now);
  }
  return withBucket(monthsToDate(month, 1, now));
}

/** Compared with the same number of days just before. Dates the wrong way round are swapped. */
export function customPeriod(from: string, to: string, now = today()): Period {
  const [first, last] = [from, to].map((day) => (day > now ? now : day)).sort();
  const length = daysBetween(first, last) + 1;
  return withBucket({
    from: first,
    to: last,
    previousFrom: addDays(first, -length),
    previousTo: addDays(first, -1),
  });
}

/** Up to a month is shown by day, up to three years by month. */
function withBucket(period: Omit<Period, "bucket">): Period {
  const days = daysBetween(period.from, period.to) + 1;
  return { ...period, bucket: days <= 31 ? "day" : days <= 1096 ? "month" : "year" };
}

export const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/** A bar's name. `short` leaves out what the axis has no room for. */
export function bucketLabel(startsOn: string, bucket: Bucket, short = false): string {
  if (bucket === "year") return startsOn.slice(0, 4);
  if (bucket === "month") return short ? formatMonth(startsOn).split(" ")[0] : formatMonth(startsOn);
  return short ? formatShortDate(startsOn) : formatDate(startsOn);
}
