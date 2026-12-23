import "server-only";
import { z } from "zod";
import { getBudgetUse, getOverview, getSavings, getSharedInsights, getSpending } from "@/features/insights/data";
import { type PeriodName, periodNames, resolvePeriod } from "@/features/insights/period";
import { getMoneyPosition, getPocketOptions } from "@/features/pockets/data";
import type { SpaceSummary } from "@/features/spaces/types";
import { today } from "@/lib/dates";
import { calendarDay } from "@/lib/validation";
import { type Lookup, lookup } from "./assistant";
import {
  budgetFigures,
  goalPlan,
  incomeAndExpenses,
  pocketFigures,
  recentActivity,
  savingsAndGoals,
  spaceBudgets,
  spaceGoals,
  spaceSpending,
  spaceTotals,
  spendingByCategory,
} from "./facts";

const periodInput = z
  .object({
    period: z
      .enum(Object.keys(periodNames) as [PeriodName, ...PeriodName[]])
      .describe("Which days to look at. Use custom with from and to for anything the others don't cover, such as a whole earlier year."),
    from: calendarDay.optional().describe("First day as YYYY-MM-DD. Only with custom."),
    to: calendarDay.optional().describe("Last day as YYYY-MM-DD. Only with custom."),
  })
  .refine(({ period, from, to }) => period !== "custom" || (from && to), "custom needs both from and to.");

const periodOf = ({ period, from, to }: z.output<typeof periodInput>) =>
  resolvePeriod({ period, from: from ?? null, to: to ?? null });

/**
 * What the assistant can look up about someone's own records. Each lookup goes through the same functions as
 * the pages, with the signed-in person's session, so the database only ever returns their rows. None writes.
 */
export const personalLookups: Lookup[] = [
  lookup({
    name: "income_and_expenses",
    description: "Income, expenses, net cash flow and savings of a period, compared with the period before.",
    parameters: periodInput,
    run: async (input) => {
      const period = periodOf(input);
      return incomeAndExpenses(await getOverview(period), period);
    },
  }),
  lookup({
    name: "spending_by_category",
    description: "What was spent in each category, how that changed, patterns worth reviewing, and payments that repeat.",
    parameters: periodInput,
    run: async (input) => {
      const period = periodOf(input);
      return spendingByCategory(await getSpending(period), period);
    },
  }),
  lookup({
    name: "savings_and_goals",
    description: "What was added to savings goals in a period, and every goal with its balance, target and deadline.",
    parameters: periodInput,
    run: async (input) => {
      const period = periodOf(input);
      return savingsAndGoals(await getSavings(period), period);
    },
  }),
  lookup({
    name: "goal_estimates",
    description:
      "What goals still need by day, week or month to be reached in time, when the recent pace reaches them, and when a given amount would.",
    parameters: z.object({
      goal: z.string().trim().max(80).optional().describe("The goal's name. Leave it out for all active goals."),
      by: calendarDay.optional().describe("A date to reach it by, as YYYY-MM-DD, instead of the goal's own deadline."),
      amount: z.number().positive().max(1_000_000_000).optional().describe("Pesos added each time, to see when that reaches the goal."),
      every: z.enum(["day", "week", "month"]).optional().describe("How often the amount is added."),
    }),
    run: async ({ goal: name, by, amount, every }) => {
      const now = today();
      const { goals } = await getSavings(resolvePeriod({ period: "this-month", from: null, to: null }));
      const active = goals.filter(({ status }) => status === "active");
      const chosen = name ? active.filter((goal) => goal.name.toLowerCase() === name.toLowerCase()) : active;
      if (chosen.length === 0) {
        return active.length === 0
          ? "There are no goals that still need money."
          : `No active goal has that name. Active goals: ${active.map((goal) => goal.name).join("; ")}`;
      }
      return goalPlan(chosen, { by, every, amount: amount && Math.max(1, Math.round(amount * 100)) }, now);
    },
  }),
  lookup({
    name: "budgets",
    description: "Every budget of a period: its limit, what was spent, what is left, and whether it is near or over the limit.",
    parameters: periodInput,
    run: async (input) => {
      const period = periodOf(input);
      return budgetFigures((await getBudgetUse(period)).budgets, period);
    },
  }),
  lookup({
    name: "pockets",
    description: "What each pocket holds today, and what isn't set aside for anything.",
    parameters: z.object({}),
    run: async () => {
      const [position, pockets] = await Promise.all([getMoneyPosition(), getPocketOptions()]);
      return pocketFigures(position, pockets, today());
    },
  }),
  lookup({
    name: "recent_activity",
    description: "The latest few single entries of a period, with their titles. Only for questions about recent activity.",
    parameters: periodInput,
    run: async (input) => {
      const period = periodOf(input);
      return recentActivity(await getOverview(period), period);
    },
  }),
];

/** The same for one space, which the caller has checked the person is in. The database checks it on every call. */
export function spaceLookups(space: Pick<SpaceSummary, "id" | "currency">, userId: string): Lookup[] {
  const about = (
    name: string,
    description: string,
    figures: typeof spaceTotals | typeof spaceGoals,
  ) =>
    lookup({
      name,
      description,
      parameters: periodInput,
      run: async (input) => {
        const period = periodOf(input);
        const data = await getSharedInsights(space.id, period);
        return data ? figures(data, period, space, userId) : "This space isn't available any more.";
      },
    });
  return [
    about("shared_income_and_expenses", "The group's income, expenses and open settlements in a period.", spaceTotals),
    about("shared_spending_by_category", "What the group spent in each category, and how that changed.", spaceSpending),
    about("shared_goals", "What the group added to shared goals in a period, and each goal's balance and target.", spaceGoals),
    about("shared_budgets", "The group's budgets of a period, and how much of each is used.", spaceBudgets),
  ];
}
