import "server-only";
import { requireUser } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { DueItem, RecurringTransaction } from "./types";

/** Every plan of the signed-in person, the next one first. Finished ones come last. */
export async function getRecurring(): Promise<RecurringTransaction[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recurring_transactions")
    .select("*, category:transaction_categories(name, icon)")
    .order("next_on", { nullsFirst: false })
    .order("title")
    .order("id")
    .overrideTypes<RecurringTransaction[], { merge: false }>();
  if (error) throw new Error(`Could not load your recurring transactions (${error.code})`);
  return data;
}

/** Planned days that have come and wait to be recorded, the oldest first. */
export async function getDueItems(): Promise<{ items: DueItem[]; total: number }> {
  await requireUser();
  const supabase = await createClient();
  const { data, count, error } = await supabase
    .from("recurring_occurrences")
    .select(
      "id, due_on, problem, recurring:recurring_transactions(type, title, amount, category_id, payment_method, pocket_id, notes, category:transaction_categories(name, icon))",
      { count: "exact" },
    )
    .eq("status", "waiting")
    .order("due_on")
    .order("id")
    .limit(50)
    .overrideTypes<DueItem[], { merge: false }>();
  if (error) throw new Error(`Could not load what is due (${error.code})`);
  return { items: data, total: count ?? data.length };
}
