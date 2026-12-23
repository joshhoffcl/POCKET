import { z } from "zod";
import { calendarDay, optional } from "../../lib/validation.ts";
import { transactionSchema } from "../transactions/schemas.ts";
import { frequencies, type FrequencyName } from "./schedule.ts";

const wholeNumber = (min: number, max: number, message: string) =>
  z.string().regex(/^\d{1,3}$/, message).transform(Number).refine((number) => number >= min && number <= max, message);

export const recurringSchema = transactionSchema
  .omit({ date: true })
  .extend({
    frequency: z.enum(["custom", ...Object.keys(frequencies)] as [FrequencyName, ...FrequencyName[]], "Choose how often."),
    every: wholeNumber(1, 365, "Enter a number from 1 to 365.").default(1),
    unit: z.enum(["day", "week", "month"], "Choose days, weeks or months.").default("month"),
    startsOn: calendarDay,
    endsOn: optional(calendarDay),
    remindDays: wholeNumber(0, 7, "Choose when to remind you."),
    // Anything but the explicit choice means asking first.
    mode: z.enum(["ask", "automatic"]).catch("ask"),
  })
  .refine(({ startsOn, endsOn }) => endsOn === null || endsOn >= startsOn, {
    path: ["endsOn"],
    message: "Choose the first day or a later one.",
  })
  .transform(({ frequency, every, unit, ...plan }) => ({
    ...plan,
    ...(frequency === "custom" ? { every, unit } : { every: frequencies[frequency].every, unit: frequencies[frequency].unit }),
  }));
