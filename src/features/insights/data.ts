import "server-only";
import { io } from "next/cache";
import { requireUser } from "@/features/auth/session";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import type { SpaceSummary } from "@/features/spaces/types";
import { type Period, periodSchema, resolvePeriod } from "./period";
import type { Budgets, Overview, Savings, SharedInsights, Spending } from "./types";

type Functions = Database["public"]["Functions"];
type InsightsFunction = Extract<keyof Functions, `insights_${string}`>;

/** Reads the period from the URL. `io` keeps today's date out of prerendered pages. */
export async function readPeriod(searchParams: Promise<Record<string, string | string[] | undefined>>) {
  const filters = periodSchema.parse(await searchParams);
  await io();
  return { filters, period: resolvePeriod(filters) };
}

/**
 * One page's figures, added up by the database with the caller's own rights. They are never cached: the
 * answer depends on who asks, and a new record has to show at once.
 */
async function insights<Result>(name: InsightsFunction, args: Functions[InsightsFunction]["Args"]): Promise<Result> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(`Could not add up your insights (${error.code})`);
  return data as Result;
}

const periodArgs = ({ from, to, previousFrom, previousTo }: Period) => ({
  from_date: from,
  to_date: to,
  previous_from: previousFrom,
  previous_to: previousTo,
});

export const getOverview = (period: Period) =>
  insights<Overview>("insights_overview", { ...periodArgs(period), bucket: period.bucket });

export const getSpending = (period: Period, category?: string) =>
  insights<Spending>("insights_spending", { ...periodArgs(period), category });

export const getSavings = (period: Period, goal?: string) =>
  insights<Savings>("insights_savings", { ...periodArgs(period), goal });

export const getBudgetUse = ({ from, to }: Period, category?: string) =>
  insights<Budgets>("insights_budgets", { from_date: from, to_date: to, category });

/** Null for a space the user isn't an active member of. */
export const getSharedInsights = (space: string, period: Period) =>
  insights<SharedInsights | null>("insights_shared", { space, ...periodArgs(period) });

/** The user's spaces for a menu, archived ones last. */
export async function getSpaceChoices() {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shared_space_summaries")
    .select("id, name, currency, archived_at")
    .order("archived_at", { nullsFirst: true })
    .order("created_at", { ascending: false })
    .overrideTypes<Pick<SpaceSummary, "id" | "name" | "currency" | "archived_at">[], { merge: false }>();
  if (error) throw new Error(`Could not load your spaces (${error.code})`);
  return data;
}

/** The user's own goals for a menu. */
export async function getGoalChoices(): Promise<{ id: string; name: string }[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("savings_goals").select("id, name").order("name").order("id");
  if (error) throw new Error(`Could not load your goals (${error.code})`);
  return data;
}
