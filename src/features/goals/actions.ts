"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/features/auth/session";
import { today } from "@/lib/dates";
import { type FormState, invalidFields } from "@/lib/form-state";
import type { TablesInsert } from "@/lib/supabase/database.types";
import { saveCover } from "@/lib/supabase/images";
import { saveResult } from "@/lib/supabase/save-result";
import { createClient } from "@/lib/supabase/server";
import { formValues, recordId } from "@/lib/validation";
import { goalEntrySchema, goalSchema, newGoalSchema, savingsReminderSchema } from "./schemas";

const unknownRecord: FormState = { status: "error", message: "This no longer exists. Reload the page." };

export async function createGoal(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = newGoalSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);
  const goal = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_savings_goal", {
    goal_id: goal.id,
    name: goal.name,
    target_amount: goal.targetAmount,
    category: goal.category,
    icon: goal.icon,
    target_date: goal.targetDate ?? undefined,
    description: goal.description,
    initial_amount: goal.initialAmount ?? undefined,
  });
  const result = saveResult(error, "Goal created.", "The goal wasn’t saved.");
  if (result.status === "success" && !(await saveGoalCover(user.id, goal.id, formData))) {
    return { ...result, message: "Goal created without its cover image. Add the image again from Edit." };
  }
  return result;
}

export async function updateGoal(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = goalSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);
  const goal = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from("savings_goals")
    .update({
      name: goal.name,
      target_amount: goal.targetAmount,
      target_date: goal.targetDate,
      description: goal.description,
      category: goal.category,
      icon: goal.icon,
    })
    .eq("id", goal.id)
    .select("id")
    .single();
  const result = saveResult(error, "Goal updated.", "Your changes weren’t saved.");
  if (result.status === "success" && !(await saveGoalCover(user.id, goal.id, formData))) {
    return { status: "error", message: "Everything but the cover image was saved. Choose the image again to retry." };
  }
  return result;
}

export async function archiveGoal(_: FormState, formData: FormData): Promise<FormState> {
  return setArchivedAt(formData, new Date().toISOString(), "Goal archived.", "The goal wasn’t archived.");
}

export async function restoreGoal(_: FormState, formData: FormData): Promise<FormState> {
  return setArchivedAt(formData, null, "Goal restored.", "The goal wasn’t restored.");
}

async function setArchivedAt(formData: FormData, archivedAt: string | null, saved: string, failed: string) {
  await requireUser();
  const id = recordId.safeParse(formData.get("id"));
  if (!id.success) return unknownRecord;
  const supabase = await createClient();
  const { error } = await supabase
    .from("savings_goals")
    .update({ archived_at: archivedAt })
    .eq("id", id.data)
    .select("id")
    .single();
  return saveResult(error, saved, failed);
}

/** Only for goals without history. The database refuses the rest. */
export async function deleteGoal(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const id = recordId.safeParse(formData.get("id"));
  if (!id.success) return unknownRecord;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("savings_goals")
    .delete()
    .eq("id", id.data)
    .select("cover_path")
    .single();
  if (error?.code === "23503") {
    return { status: "error", message: "This goal has contribution history, so it can’t be deleted. Archive it instead." };
  }
  if (error) return saveResult(error, "", "The goal wasn’t deleted.");

  if (data.cover_path) {
    const removal = await supabase.storage.from("goal-covers").remove([data.cover_path]);
    if (removal.error) console.error("Cover left behind after a goal was deleted", { message: removal.error.message });
  }
  // The goal's own page can't be refreshed once the goal is gone. It navigates away instead.
  if (formData.get("leaving") !== "1") revalidatePath("/", "layout");
  return { status: "success", message: "Goal deleted." };
}

export async function addGoalEntry(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = goalEntrySchema.extend({ goalId: recordId }).safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);
  const entry = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.from("savings_goal_entries").insert({
    id: entry.id,
    goal_id: entry.goalId,
    type: entry.type,
    amount: entry.amount,
    entry_date: entry.date,
    note: entry.note,
  });
  return saveResult(
    error,
    entry.type === "deposit" ? "Deposit recorded." : "Withdrawal recorded.",
    `The ${entry.type} wasn’t saved.`,
  );
}

/** Reverses the entry and records its replacement in one step. */
export async function correctGoalEntry(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = goalEntrySchema.extend({ entryId: recordId }).safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);
  const entry = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("correct_goal_entry", {
    entry_id: entry.entryId,
    replacement_id: entry.id,
    type: entry.type,
    amount: entry.amount,
    entry_date: entry.date,
    note: entry.note,
  });
  return saveResult(error, "Entry corrected.", "The correction wasn’t saved.");
}

export async function reverseGoalEntry(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const id = recordId.safeParse(formData.get("id"));
  const entryId = recordId.safeParse(formData.get("entryId"));
  if (!id.success || !entryId.success) return unknownRecord;

  const supabase = await createClient();
  const original = await supabase
    .from("savings_goal_entries")
    .select("goal_id, type, amount")
    .eq("id", entryId.data)
    .single();
  if (original.error) return saveResult(original.error, "", "The entry wasn’t reversed.");

  // A trigger sets the type, amount and date from the original, whatever is sent here.
  const { error } = await supabase
    .from("savings_goal_entries")
    .insert({ ...original.data, id: id.data, entry_date: today(), reverses_id: entryId.data });
  return saveResult(error, "Entry reversed.", "The entry wasn’t reversed.");
}

async function saveGoalCover(userId: string, goalId: string, formData: FormData) {
  const supabase = await createClient();
  return saveCover("goal-covers", `${userId}/${goalId}`, formData, (cover_path) =>
    supabase.from("savings_goals").update({ cover_path }).eq("id", goalId).select("id").single(),
  );
}

export async function saveSavingsReminder(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = savingsReminderSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);
  const { goalId, amount, unit, startsOn } = parsed.data;
  const supabase = await createClient();
  // The generated types ask for `next_on`, which only the database may set.
  const reminder = { goal_id: goalId, amount, unit, starts_on: startsOn } as TablesInsert<"savings_reminders">;
  const { error } = await supabase.from("savings_reminders").upsert(reminder, { onConflict: "goal_id" });
  return saveResult(error, "Reminder saved.", "The reminder wasn’t saved.");
}

export async function deleteSavingsReminder(goalId: string): Promise<FormState> {
  await requireUser();
  const id = recordId.safeParse(goalId);
  if (!id.success) return unknownRecord;
  const supabase = await createClient();
  const { error } = await supabase.from("savings_reminders").delete().eq("goal_id", id.data);
  return saveResult(error, "Reminder turned off.", "The reminder is still on.");
}
