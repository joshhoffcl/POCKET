import { z } from "zod";
import { calendarDay, pageNumber, pesoAmount, recordId, requiredText } from "../../lib/validation.ts";
import { type BudgetPeriod, budgetPeriods, lastDayOf } from "./period.ts";

const budgetFields = z.object({
  id: recordId,
  name: requiredText(80, "Give the budget a name."),
  categoryId: z.uuid("Choose a category."),
  amount: pesoAmount,
  startsOn: calendarDay,
  endsOn: calendarDay,
});

type Dates = { period?: BudgetPeriod; startsOn: string; endsOn: string };

/** The rules between the dates, which the database checks as well. */
function checkDates({ period = "monthly", startsOn, endsOn }: Dates, context: z.RefinementCtx) {
  const lastDay = lastDayOf(period, startsOn);
  if (endsOn < startsOn) {
    context.addIssue({ code: "custom", path: ["endsOn"], message: "Choose the start date or a later day." });
  } else if (lastDay && endsOn > lastDay) {
    const length = period === "weekly" ? "week" : "month";
    context.addIssue({ code: "custom", path: ["endsOn"], message: `A ${period} budget covers one ${length} at most.` });
  }
}

export const budgetSchema = budgetFields.superRefine(checkDates);

export const sharedBudgetSchema = budgetFields
  .extend({ spaceId: recordId, period: z.enum(Object.keys(budgetPeriods) as [BudgetPeriod, ...BudgetPeriod[]]) })
  .superRefine(checkDates);

export const budgetFilterSchema = z.object({
  status: z.enum(["current", "upcoming", "past", "archived"]).catch("current"),
  q: z.string().trim().max(80).catch(""),
  sort: z.enum(["used", "period", "amount"]).catch("used"),
  page: pageNumber,
});
export type BudgetFilters = z.output<typeof budgetFilterSchema>;
