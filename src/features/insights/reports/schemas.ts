import { z } from "zod";
import { addMonths, lastDayOfMonth, monthsToDate, today } from "../../../lib/dates.ts";
import { calendarDay } from "../../../lib/validation.ts";
import { customPeriod, daysBetween, type Period } from "../period.ts";

export const reportTypes = {
  monthly: "Monthly report",
  quarterly: "Quarterly report",
  annual: "Annual report",
  "income-expense": "Income and expenses",
  savings: "Savings progress",
  budgets: "Budget performance",
  shared: "Shared space report",
} as const;

export type ReportType = keyof typeof reportTypes;

/** Strict on purpose: a download with a filter that isn't understood is refused, not silently widened. */
export const reportFilterSchema = z.object({
  type: z.enum(Object.keys(reportTypes) as [ReportType, ...ReportType[]]).default("monthly"),
  from: calendarDay.optional(),
  to: calendarDay.optional(),
  category: z.uuid().optional(),
  goal: z.uuid().optional(),
  space: z.uuid().optional(),
});
export type ReportFilters = z.output<typeof reportFilterSchema>;

export const reportFormats = ["csv", "pdf"] as const;
export const exportSchema = reportFilterSchema.extend({ format: z.enum(reportFormats) });

/** The calendar units a report always covers whole. The others take any two dates. */
export const wholePeriods: Partial<Record<ReportType, { months: number; name: string }>> = {
  monthly: { months: 1, name: "month" },
  quarterly: { months: 3, name: "quarter" },
  annual: { months: 12, name: "year" },
};

/** Up to today at most. A date that was left out follows from the other one, or is this month. */
export function reportPeriod({ type, from, to }: Pick<ReportFilters, "type" | "from" | "to">, now = today()): Period {
  const whole = wholePeriods[type];
  let period: Omit<Period, "bucket">;
  if (whole) {
    const day = from && from < now ? from : now;
    const month = Number(day.slice(5, 7));
    const first = month - ((month - 1) % whole.months);
    period = monthsToDate(`${day.slice(0, 5)}${String(first).padStart(2, "0")}`, whole.months, now);
  } else if (from || to) {
    period = customPeriod(from ?? `${to!.slice(0, 7)}-01`, to ?? now, now);
  } else {
    period = monthsToDate(now.slice(0, 7), 1, now);
  }
  return { ...period, bucket: daysBetween(period.from, period.to) > 1096 ? "year" : "month" };
}

/** Whether the report covers its month, quarter or year to the last day. */
export function isComplete(type: ReportType, { from, to }: Period): boolean {
  const months = wholePeriods[type]?.months;
  return !months || to === lastDayOfMonth(addMonths(from.slice(0, 7), months - 1));
}

/** The export address for these filters. */
export function exportHref(filters: ReportFilters, format: (typeof reportFormats)[number]): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries({ ...filters, format })) if (value) params.set(name, value);
  return `/insights/reports/export?${params}`;
}
