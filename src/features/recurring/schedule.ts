import { type Frequency, stepsAfter } from "../insights/forecast.ts";

/** The first is the default. "custom" is every other combination. */
export const frequencies = {
  monthly: { label: "Every month", every: 1, unit: "month" },
  weekly: { label: "Every week", every: 1, unit: "week" },
  daily: { label: "Every day", every: 1, unit: "day" },
  quarterly: { label: "Every quarter", every: 3, unit: "month" },
  yearly: { label: "Every year", every: 12, unit: "month" },
} as const satisfies Record<string, { label: string } & Schedule>;

export type FrequencyName = keyof typeof frequencies | "custom";
export type Schedule = { every: number; unit: Frequency };

export function frequencyOf({ every, unit }: Schedule): FrequencyName {
  const found = Object.entries(frequencies).find(([, one]) => one.every === every && one.unit === unit);
  return (found?.[0] as FrequencyName | undefined) ?? "custom";
}

/** "Every quarter", "Every 2 weeks". */
export function describeSchedule(schedule: Schedule): string {
  const name = frequencyOf(schedule);
  return name === "custom" ? `Every ${schedule.every} ${schedule.unit}s` : frequencies[name].label;
}

type Planned = Schedule & {
  starts_on: string;
  ends_on: string | null;
  /** The database decides both. Null when nothing comes after. */
  next_on: string | null;
  next_step: number;
  paused_at: string | null;
};

/** The days a plan comes back from its next one up to `until`, counted as the database counts them. */
export function daysPlanned({ starts_on, ends_on, next_on, next_step, paused_at, every, unit }: Planned, until: string): string[] {
  const days: string[] = [];
  if (next_on === null || paused_at !== null) return days;
  const last = ends_on !== null && ends_on < until ? ends_on : until;
  for (let step = next_step, day = next_on; day <= last; day = stepsAfter(starts_on, ++step * every, unit)) days.push(day);
  return days;
}

/** What plans add up to until a day. Planned only: none of it is recorded. */
export function plannedTotals(plans: (Planned & { type: "income" | "expense"; amount: number })[], until: string) {
  const totals = { income: 0, expense: 0 };
  for (const plan of plans) totals[plan.type] += plan.amount * daysPlanned(plan, until).length;
  return totals;
}
