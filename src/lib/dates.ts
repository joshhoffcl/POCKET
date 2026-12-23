const timeZone = "Asia/Manila";

const month = new Intl.DateTimeFormat("en-PH", {
  month: "short",
  year: "numeric",
  timeZone,
});

const fullDay = new Intl.DateTimeFormat("en-PH", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone,
});
const shortDay = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", timeZone });
const timestamp = new Intl.DateTimeFormat("en-PH", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone,
});
const isoDay = new Intl.DateTimeFormat("en-CA", { timeZone });

/** Today in Manila as YYYY-MM-DD, the form the date columns and date inputs use. */
export const today = (at = new Date()) => isoDay.format(at);

/** `day` is YYYY-MM-DD. */
export function addDays(day: string, count: number): string {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

/** The same day next month, or that month's last day if it is shorter. PostgreSQL adds a month the same way. */
export function oneMonthAfter(day: string): string {
  const [year, monthNumber, dayNumber] = day.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, monthNumber, Math.min(dayNumber, lastDay))).toISOString().slice(0, 10);
}

/** The month `count` months from `month`. Both are YYYY-MM. */
export function addMonths(month: string, count: number): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber - 1 + count, 1)).toISOString().slice(0, 7);
}

export type MonthPeriod = ReturnType<typeof monthsToDate>;

/** The last day of a month. Takes YYYY-MM. */
export const lastDayOfMonth = (month: string) => addDays(`${addMonths(month, 1)}-01`, -1);

/** `count` months starting with `month` (YYYY-MM), up to today, and the same stretch just before them. */
export function monthsToDate(month: string, count: number, now = today()) {
  const lastDay = lastDayOfMonth(addMonths(month, count - 1));
  const to = now < lastDay ? now : lastDay;
  const previousLastDay = lastDayOfMonth(addMonths(to.slice(0, 7), -count));
  const sameDay = `${previousLastDay.slice(0, 7)}-${to.slice(8)}`;
  return {
    from: `${month}-01`,
    to,
    previousFrom: `${addMonths(month, -count)}-01`,
    // A finished month is compared with a whole month, and the 31st with a shorter month's last day.
    previousTo: to === lastDayOfMonth(to.slice(0, 7)) || sameDay > previousLastDay ? previousLastDay : sameDay,
  };
}

/** A month up to today, and the same stretch of the month before to compare it with. */
export const monthToDate = (month: string, now = today()) => monthsToDate(month, 1, now);

export const formatMonth = (iso: string) => month.format(new Date(iso));
/** "Dec 23", for chart axes. */
export const formatShortDate = (iso: string) => shortDay.format(new Date(iso));
export const formatDate = (iso: string) => fullDay.format(new Date(iso));
/** "Dec 1 – 31, 2026". Both days are included. */
export const formatDateRange = (from: string, to: string) => fullDay.formatRange(new Date(from), new Date(to));
export const formatDateTime = (iso: string) => timestamp.format(new Date(iso));
