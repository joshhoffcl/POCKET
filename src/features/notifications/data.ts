import "server-only";
import { cache } from "react";
import { requireUser } from "@/features/auth/session";
import { listResult, pageRange } from "@/lib/supabase/list";
import { createClient } from "@/lib/supabase/server";
import type { NotificationFilters } from "./schemas";
import { type Topic, topics } from "./topics";
import type { Notification } from "./types";

/** Cached for the request: the phone header, the sidebar and the page all show it. */
export const getUnreadCount = cache(async (): Promise<number> => {
  await requireUser();
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null);
  // A count that didn't load must not take down every page, so the badge just stays away.
  if (error) console.error("Could not count notifications", { code: error.code });
  return count ?? 0;
});

/** Newest first. Row level security limits them to the signed-in user. */
export async function getNotifications({ show, page }: NotificationFilters) {
  await requireUser();
  const supabase = await createClient();
  let query = supabase
    .from("notifications")
    .select("id, type, space_id, entity_id, text, amount, from_date, to_date, read_at, created_at, shared_spaces(name, currency)", {
      count: "exact",
    });
  if (show === "unread") query = query.is("read_at", null);
  const response = await query
    .order("created_at", { ascending: false })
    .order("id")
    .range(...pageRange(page))
    .overrideTypes<Notification[], { merge: false }>();
  const { rows, total } = listResult(response, "your notifications");
  return { notifications: rows, total };
}

/** What the person chose to hear about, and the summaries they switched on, as "money-week". */
export async function getNotificationChoices(): Promise<{ topics: Set<Topic>; summaries: Set<string> }> {
  await requireUser();
  const supabase = await createClient();
  const [settings, schedules] = await Promise.all([
    supabase.from("notification_settings").select("muted").maybeSingle(),
    supabase.from("summary_schedules").select("kind, every"),
  ]);
  const error = settings.error ?? schedules.error;
  if (error) throw new Error(`Could not load your notification choices (${error.code})`);
  const muted = settings.data?.muted ?? [];
  return {
    topics: new Set((Object.keys(topics) as Topic[]).filter((topic) => !muted.includes(topic))),
    summaries: new Set(schedules.data!.map(({ kind, every }) => `${kind}-${every}`)),
  };
}

/** The unread notifications about one record, to mark as read once its page is open. */
export async function getUnreadAbout(entityId: string): Promise<string[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .select("id")
    .eq("entity_id", entityId)
    .is("read_at", null);
  // Like the badge, this must not take down the page.
  if (error) console.error("Could not look for notifications", { code: error.code });
  return (data ?? []).map(({ id }) => id);
}
