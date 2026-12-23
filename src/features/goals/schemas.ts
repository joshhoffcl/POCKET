import { z } from "zod";
import { today } from "../../lib/dates.ts";
import {
  calendarDay,
  optional,
  optionalText,
  pageNumber,
  pastDay,
  pesoAmount,
  recordId,
  requiredText,
} from "../../lib/validation.ts";

/** The same list is a check constraint on `savings_goals.category`. */
export const goalCategories = {
  emergency: "Emergency fund",
  travel: "Travel",
  home: "Home",
  education: "Education",
  gadgets: "Gadgets",
  health: "Health",
  family: "Family",
  other: "Other",
} as const;

export type GoalCategory = keyof typeof goalCategories;

export const goalSchema = z.object({
  id: recordId,
  name: requiredText(80, "Give the goal a name."),
  targetAmount: pesoAmount,
  targetDate: optional(calendarDay),
  description: optionalText(500),
  category: z.enum(Object.keys(goalCategories) as [GoalCategory, ...GoalCategory[]], "Choose a category."),
  icon: z.string("Choose an icon.").regex(/^[a-z0-9-]{1,30}$/, "Choose an icon."),
});

export const newGoalSchema = goalSchema.extend({
  targetDate: optional(calendarDay.refine((day) => day >= today(), "Choose today or a later date.")),
  initialAmount: optional(pesoAmount),
});

export const goalEntrySchema = z.object({
  id: recordId,
  type: z.enum(["deposit", "withdrawal"], "Choose deposit or withdrawal."),
  amount: pesoAmount,
  date: pastDay,
  note: optionalText(300),
});

export const savingsReminderSchema = z.object({
  goalId: recordId,
  amount: optional(pesoAmount),
  unit: z.enum(["day", "week", "month"], "Choose how often."),
  startsOn: calendarDay,
});

export const goalFilterSchema = z.object({
  status: z.enum(["active", "completed", "archived"]).catch("active"),
  q: z.string().trim().max(80).catch(""),
  sort: z.enum(["deadline", "progress", "amount", "newest"]).catch("deadline"),
  page: pageNumber,
});
export type GoalFilters = z.output<typeof goalFilterSchema>;

export const goalHistoryFilterSchema = z.object({
  goal: z.uuid().or(z.literal("")).catch(""),
  type: z.enum(["deposit", "withdrawal"]).or(z.literal("")).catch(""),
  from: calendarDay.or(z.literal("")).catch(""),
  to: calendarDay.or(z.literal("")).catch(""),
  page: pageNumber,
});
export type GoalHistoryFilters = z.output<typeof goalHistoryFilterSchema>;
