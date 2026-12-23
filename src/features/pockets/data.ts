import "server-only";
import { cache } from "react";
import { requireUser } from "@/features/auth/session";
import { containsPattern, listResult, pageRange } from "@/lib/supabase/list";
import { createClient } from "@/lib/supabase/server";
import type { PocketActivityFilters, PocketFilters } from "./schemas";
import type { MoneyPosition, PocketActivity, PocketOption, PocketSummary } from "./types";

const sorts = {
  name: { column: "name", ascending: true },
  balance: { column: "balance", ascending: false },
  newest: { column: "created_at", ascending: false },
} as const;

export async function getPockets({ status, q, sort, page }: PocketFilters) {
  await requireUser();
  const supabase = await createClient();
  let query = supabase.from("money_pocket_summaries").select("*", { count: "exact" });
  query = status === "archived" ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (q) query = query.ilike("name", containsPattern(q));
  const { column, ascending } = sorts[sort];
  const response = await query
    .order(column, { ascending })
    .order("id")
    .range(...pageRange(page))
    .overrideTypes<PocketSummary[], { merge: false }>();
  const { rows, total } = listResult(response, "your pockets");
  return { pockets: rows, total };
}

/** Null when the pocket doesn't exist or belongs to someone else. The two look the same on purpose. */
export async function getPocket(id: string): Promise<PocketSummary | null> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("money_pocket_summaries")
    .select("*")
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<PocketSummary, { merge: false }>();
  if (error) throw new Error(`Could not load the pocket (${error.code})`);
  return data;
}

/** Everything that moved a pocket's balance, newest first. */
export async function getPocketActivity(pocketId: string, { show, page }: PocketActivityFilters) {
  await requireUser();
  const supabase = await createClient();
  let query = supabase.from("pocket_activity").select("*", { count: "exact" }).eq("pocket_id", pocketId);
  if (show === "spending") query = query.eq("kind", "expense");
  if (show === "moves") query = query.in("kind", ["added", "taken_out", "transfer"]);
  const response = await query
    .order("day", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id")
    .range(...pageRange(page))
    .overrideTypes<PocketActivity[], { merge: false }>();
  const { rows, total } = listResult(response, "this pocket’s activity");
  return { activity: rows, total };
}

/** Every pocket, archived ones too, for forms and for naming the pocket on a transaction. */
export const getPocketOptions = cache(async (): Promise<PocketOption[]> => {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("money_pocket_summaries")
    .select("id, name, balance, archived_at")
    .order("name")
    .overrideTypes<PocketOption[], { merge: false }>();
  if (error) throw new Error(`Could not load your pockets (${error.code})`);
  return data;
});

export async function getMoneyPosition(): Promise<MoneyPosition> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("money_position").single();
  if (error) throw new Error(`Could not add up your money (${error.code})`);
  return data;
}
