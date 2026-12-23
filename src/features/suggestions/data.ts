import "server-only";
import { io } from "next/cache";
import { cache } from "react";
import { requireUser } from "@/features/auth/session";
import { getBudgetUse, getSavings, getSpending } from "@/features/insights/data";
import { customPeriod, resolvePeriod } from "@/features/insights/period";
import { addMonths, lastDayOfMonth, today } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { buildSuggestions } from "./suggestions";

/** Works everything out from the records as they are now. Every query runs with the signed-in person's rights. */
export const getSuggestions = cache(async () => {
  await requireUser();
  await io();
  const now = today();
  const month = now.slice(0, 7);
  const thisMonth = resolvePeriod({ period: "this-month", from: null, to: null }, now);
  const finished = customPeriod(`${addMonths(month, -3)}-01`, lastDayOfMonth(addMonths(month, -1)), now);
  const supabase = await createClient();
  const [savings, spendingNow, spendingFinished, budgetsNow, budgetsFinished, emergency, dismissals] = await Promise.all([
    getSavings(thisMonth),
    getSpending(thisMonth),
    getSpending(finished),
    getBudgetUse(thisMonth),
    getBudgetUse(finished),
    supabase.from("savings_goals").select("id").eq("category", "emergency"),
    supabase.from("suggestion_dismissals").select("key"),
  ]);
  const error = emergency.error ?? dismissals.error;
  if (error) throw new Error(`Could not work out your suggestions (${error.code})`);
  const { suggestions, missing } = buildSuggestions({
    today: now,
    savings,
    emergencyGoals: new Set(emergency.data!.map(({ id }) => id)),
    thisMonth: spendingNow,
    finished: spendingFinished,
    finishedBudgets: budgetsFinished.budgets,
    currentBudgets: budgetsNow.budgets,
  });
  const dismissed = new Set(dismissals.data!.map(({ key }) => key));
  return {
    current: suggestions.filter(({ key }) => !dismissed.has(key)),
    dismissed: suggestions.filter(({ key }) => dismissed.has(key)),
    missing,
    workedOutAt: new Date().toISOString(),
  };
});
