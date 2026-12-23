import "server-only";
import { cache } from "react";
import { requireUser } from "@/features/auth/session";
import { listResult, pageRange } from "@/lib/supabase/list";
import { createClient } from "@/lib/supabase/server";
import type { NotificationFilters } from "./schemas";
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
    .select("id, type, space_id, entity_id, text, amount, read_at, created_at, shared_spaces(name, currency)", {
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
