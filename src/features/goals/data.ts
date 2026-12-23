import "server-only";
import { requireUser } from "@/features/auth/session";
import { signedUrls } from "@/lib/supabase/images";
import { containsPattern, listResult, pageRange } from "@/lib/supabase/list";
import { createClient } from "@/lib/supabase/server";
import type { GoalFilters, GoalHistoryFilters } from "./schemas";
import type { GoalEntry, GoalSummary, GoalWithCover, SavingsReminder } from "./types";

export const goalSorts = {
  deadline: { column: "target_date", ascending: true },
  progress: { column: "progress", ascending: false },
  amount: { column: "target_amount", ascending: false },
  newest: { column: "created_at", ascending: false },
} as const;

export async function getGoals({ status, q, sort, page }: GoalFilters) {
  await requireUser();
  const supabase = await createClient();
  let query = supabase.from("savings_goal_summaries").select("*", { count: "exact" }).eq("status", status);
  if (q) query = query.ilike("name", containsPattern(q));
  const { column, ascending } = goalSorts[sort];
  const response = await query
    .order(column, { ascending, nullsFirst: false })
    .order("id")
    .range(...pageRange(page))
    .overrideTypes<GoalSummary[], { merge: false }>();
  const { rows, total } = listResult(response, "your goals");
  return { goals: await withCovers("goal-covers", rows), total };
}

/** Null when the goal doesn't exist or belongs to someone else. The two look the same on purpose. */
export async function getGoal(id: string): Promise<GoalWithCover | null> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("savings_goal_summaries")
    .select("*")
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<GoalSummary, { merge: false }>();
  if (error) throw new Error(`Could not load the goal (${error.code})`);
  return data && (await withCovers("goal-covers", [data]))[0];
}

export async function getGoalHistory({ goal, type, from, to, page }: GoalHistoryFilters) {
  await requireUser();
  const supabase = await createClient();
  let query = supabase.from("savings_goal_history").select("*", { count: "exact" });
  if (goal) query = query.eq("goal_id", goal);
  if (type) query = query.eq("type", type);
  if (from) query = query.gte("entry_date", from);
  if (to) query = query.lte("entry_date", to);
  const response = await query
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id")
    .range(...pageRange(page))
    .overrideTypes<GoalEntry[], { merge: false }>();
  const { rows, total } = listResult(response, "your contributions");
  return { entries: rows, total };
}

/** Every goal's name, for the filter. */
export async function getGoalNames() {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("savings_goals").select("id, name").order("name");
  if (error) throw new Error(`Could not load your goals (${error.code})`);
  return data;
}

/** A missing cover falls back to the icon, so a storage problem never hides a goal. */
export async function withCovers(bucket: string, goals: GoalSummary[]): Promise<GoalWithCover[]> {
  const urls = await signedUrls(bucket, goals.map((goal) => goal.cover_path));
  return goals.map((goal) => ({ ...goal, coverUrl: urls.get(goal.cover_path) ?? null }));
}

export async function getSavingsReminder(goalId: string): Promise<SavingsReminder | null> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("savings_reminders")
    .select("amount, unit, starts_on, next_on")
    .eq("goal_id", goalId)
    .maybeSingle()
    .overrideTypes<SavingsReminder, { merge: false }>();
  if (error) throw new Error(`Could not load the reminder (${error.code})`);
  return data;
}
