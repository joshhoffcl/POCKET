import "server-only";
import { requireUser } from "@/features/auth/session";
import { containsPattern, listResult, pageRange } from "@/lib/supabase/list";
import { createClient } from "@/lib/supabase/server";
import { goalSorts, withCovers } from "./data";
import type { GoalFilters } from "./schemas";
import type { GoalContribution, GoalSummary, GoalWithCover, SharedGoalEntry } from "./types";

export async function getSharedGoals(spaceId: string, { status, q, sort, page }: GoalFilters) {
  await requireUser();
  const supabase = await createClient();
  let query = supabase
    .from("shared_goal_summaries")
    .select("*", { count: "exact" })
    .eq("space_id", spaceId)
    .eq("status", status);
  if (q) query = query.ilike("name", containsPattern(q));
  const { column, ascending } = goalSorts[sort];
  const response = await query
    .order(column, { ascending, nullsFirst: false })
    .order("id")
    .range(...pageRange(page))
    .overrideTypes<GoalSummary[], { merge: false }>();
  const { rows, total } = listResult(response, "the goals");
  return { goals: await withCovers("space-covers", rows), total };
}

/** Null when the goal doesn't exist in this space, or the user can't see it. */
export async function getSharedGoal(spaceId: string, id: string): Promise<GoalWithCover | null> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shared_goal_summaries")
    .select("*")
    .eq("space_id", spaceId)
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<GoalSummary, { merge: false }>();
  if (error) throw new Error(`Could not load the goal (${error.code})`);
  return data && (await withCovers("space-covers", [data]))[0];
}

export async function getSharedGoalHistory(goalId: string, page: number) {
  await requireUser();
  const supabase = await createClient();
  const response = await supabase
    .from("shared_goal_history")
    .select("*", { count: "exact" })
    .eq("goal_id", goalId)
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id")
    .range(...pageRange(page))
    .overrideTypes<SharedGoalEntry[], { merge: false }>();
  const { rows, total } = listResult(response, "the contributions");
  return { entries: rows, total };
}

/** Who has how much in a goal, largest first. */
export async function getContributions(goalId: string): Promise<GoalContribution[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shared_goal_contributions")
    .select("contributor_id, amount")
    .eq("goal_id", goalId)
    .neq("amount", 0)
    .order("amount", { ascending: false })
    .overrideTypes<GoalContribution[], { merge: false }>();
  if (error) throw new Error(`Could not load the contributions (${error.code})`);
  return data;
}
