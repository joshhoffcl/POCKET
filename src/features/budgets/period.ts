import { addDays, oneMonthAfter } from "../../lib/dates.ts";

/** The same list is a check constraint on `shared_budgets.period`. Personal budgets are always monthly. */
export const budgetPeriods = { weekly: "Weekly", monthly: "Monthly", custom: "Custom dates" } as const;
export type BudgetPeriod = keyof typeof budgetPeriods;

/** The last day a full period can have. Null for custom dates, which can run as long as people like. */
export function lastDayOf(period: BudgetPeriod, startsOn: string): string | null {
  if (period === "custom" || !startsOn) return null;
  return period === "weekly" ? addDays(startsOn, 6) : addDays(oneMonthAfter(startsOn), -1);
}

/** The period right after this one. Custom dates keep their length. */
export function nextPeriod({ period, starts_on, ends_on }: { period: BudgetPeriod; starts_on: string; ends_on: string }) {
  const startsOn = addDays(ends_on, 1);
  const length = (Date.parse(ends_on) - Date.parse(starts_on)) / 86_400_000;
  return { startsOn, endsOn: lastDayOf(period, startsOn) ?? addDays(startsOn, length) };
}
