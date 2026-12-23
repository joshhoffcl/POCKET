"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/features/auth/session";
import type { FormState } from "@/lib/form-state";
import { saveResult } from "@/lib/supabase/save-result";
import { createClient } from "@/lib/supabase/server";
import { recordId } from "@/lib/validation";
import { summaryKinds, topics } from "./topics";

/** Runs while the notification's own page opens, so a failure only leaves it unread. */
export async function markAsRead(id: string) {
  await requireUser();
  const parsed = recordId.safeParse(id);
  if (!parsed.success) return;
  const supabase = await createClient();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", parsed.data);
  revalidatePath("/", "layout");
}

export async function markAllAsRead(): Promise<FormState> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .is("read_at", null);
  return saveResult(error, "Everything is marked as read.", "Your notifications are still unread.");
}

/** Each topic and summary is a checkbox. Whatever isn't ticked is off. */
export async function saveNotificationChoices(_: FormState, formData: FormData): Promise<FormState> {
  const { id } = await requireUser();
  const isTicked = (name: string) => formData.get(name) === "on";
  const muted = Object.keys(topics).filter((topic) => !isTicked(topic));
  const summaries = Object.keys(summaryKinds).flatMap((kind) =>
    (["week", "month"] as const).map((every) => ({ kind, every, isOn: isTicked(`${kind}-${every}`) })),
  );
  const supabase = await createClient();
  const { data: before, error: loadError } = await supabase.from("summary_schedules").select("kind, every");
  const wasOn = (kind: string, every: string) => before?.some((one) => one.kind === kind && one.every === every);
  // Only what changed, because a summary starts counting from the moment it was switched on.
  const added = summaries.filter(({ kind, every, isOn }) => isOn && !wasOn(kind, every));
  const removed = summaries.filter(({ kind, every, isOn }) => !isOn && wasOn(kind, every));
  const failure = "Not everything was saved. Check your choices and save them again.";
  if (loadError) return saveResult(loadError, "", failure);

  const results = await Promise.all([
    // The database fills in whose they are.
    supabase.from("notification_settings").upsert({ muted }, { onConflict: "user_id" }),
    ...(added.length > 0 ? [supabase.from("summary_schedules").insert(added.map(({ kind, every }) => ({ kind, every })))] : []),
    ...removed.map(({ kind, every }) =>
      supabase.from("summary_schedules").delete().eq("user_id", id).eq("kind", kind).eq("every", every),
    ),
  ]);
  return saveResult(results.find(({ error }) => error)?.error ?? null, "Notification choices saved.", failure);
}
