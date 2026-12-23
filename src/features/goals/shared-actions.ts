"use server";

import type { output } from "zod";
import { requireUser } from "@/features/auth/session";
import { getSpace } from "@/features/spaces/data";
import { today } from "@/lib/dates";
import { type FormState, invalidFields } from "@/lib/form-state";
import { saveCover } from "@/lib/supabase/images";
import { saveResult } from "@/lib/supabase/save-result";
import { createClient } from "@/lib/supabase/server";
import { formValues, recordId } from "@/lib/validation";
import { goalEntrySchema, goalSchema, newGoalSchema } from "./schemas";

// Goals of a Shared Space. Row level security and the entry trigger decide who may do what:
// these actions only pass on what the form says and explain the answer.

const unknownRecord: FormState = { status: "error", message: "This no longer exists. Reload the page." };
const notInSpace: FormState = { status: "error", message: "You’re not in this space any more. Reload the page." };

export async function createSharedGoal(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = newGoalSchema.omit({ initialAmount: true }).extend({ spaceId: recordId }).safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);
  const goal = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from("shared_savings_goals")
    .insert({ id: goal.id, space_id: goal.spaceId, ...columns(goal) });
  const result = saveResult(error, "Goal created.", "The goal wasn’t saved.");
  if (result.status === "success" && !(await saveGoalCover(goal.spaceId, goal.id, formData))) {
    return { ...result, message: "Goal created without its cover image. Add the image again from Edit." };
  }
  return result;
}

export async function updateSharedGoal(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = goalSchema.extend({ spaceId: recordId }).safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);
  const goal = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from("shared_savings_goals")
    .update(columns(goal))
    .eq("id", goal.id)
    .eq("space_id", goal.spaceId)
    .select("id")
    .single();
  const result = saveResult(error, "Goal updated.", "Your changes weren’t saved.");
  if (result.status === "success" && !(await saveGoalCover(goal.spaceId, goal.id, formData))) {
    return { status: "error", message: "Everything but the cover image was saved. Choose the image again to retry." };
  }
  return result;
}

export async function archiveSharedGoal(_: FormState, formData: FormData): Promise<FormState> {
  return setArchivedAt(formData, new Date().toISOString(), "Goal archived.", "The goal wasn’t archived.");
}

export async function restoreSharedGoal(_: FormState, formData: FormData): Promise<FormState> {
  return setArchivedAt(formData, null, "Goal restored.", "The goal wasn’t restored.");
}

async function setArchivedAt(formData: FormData, archivedAt: string | null, saved: string, failed: string) {
  await requireUser();
  const id = recordId.safeParse(formData.get("id"));
  if (!id.success) return unknownRecord;
  const supabase = await createClient();
  const { error } = await supabase
    .from("shared_savings_goals")
    .update({ archived_at: archivedAt })
    .eq("id", id.data)
    .select("id")
    .single();
  return saveResult(error, saved, failed);
}

/** The contributor isn't sent: the database takes it from the session. */
export async function addSharedGoalEntry(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = goalEntrySchema.extend({ spaceId: recordId, goalId: recordId }).safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);
  const entry = parsed.data;
  const space = await getSpace(entry.spaceId);
  if (!space) return notInSpace;

  const supabase = await createClient();
  const { error } = await supabase.from("shared_savings_goal_entries").insert({
    id: entry.id,
    space_id: space.id,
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
    space.currency,
  );
}

/** Reverses the entry and records its replacement in one step. */
export async function correctSharedGoalEntry(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = goalEntrySchema.extend({ spaceId: recordId, entryId: recordId }).safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);
  const entry = parsed.data;
  const space = await getSpace(entry.spaceId);
  if (!space) return notInSpace;

  const supabase = await createClient();
  const { error } = await supabase.rpc("correct_shared_goal_entry", {
    entry_id: entry.entryId,
    replacement_id: entry.id,
    type: entry.type,
    amount: entry.amount,
    entry_date: entry.date,
    note: entry.note,
  });
  return saveResult(error, "Entry corrected.", "The correction wasn’t saved.", space.currency);
}

export async function reverseSharedGoalEntry(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const id = recordId.safeParse(formData.get("id"));
  const entryId = recordId.safeParse(formData.get("entryId"));
  if (!id.success || !entryId.success) return unknownRecord;
  const space = await getSpace(String(formData.get("spaceId")));
  if (!space) return notInSpace;

  const supabase = await createClient();
  const original = await supabase
    .from("shared_savings_goal_entries")
    .select("space_id, goal_id, type, amount")
    .eq("id", entryId.data)
    .single();
  if (original.error) return saveResult(original.error, "", "The entry wasn’t reversed.");

  // A trigger sets the type, amount, date and contributor from the original, whatever is sent here.
  const { error } = await supabase
    .from("shared_savings_goal_entries")
    .insert({ ...original.data, id: id.data, entry_date: today(), reverses_id: entryId.data });
  return saveResult(error, "Entry reversed.", "The entry wasn’t reversed.", space.currency);
}

function columns(goal: Omit<output<typeof goalSchema>, "id">) {
  return {
    name: goal.name,
    target_amount: goal.targetAmount,
    target_date: goal.targetDate,
    description: goal.description,
    category: goal.category,
    icon: goal.icon,
  };
}

async function saveGoalCover(spaceId: string, goalId: string, formData: FormData) {
  const supabase = await createClient();
  return saveCover("space-covers", `${spaceId}/${goalId}`, formData, (cover_path) =>
    supabase.from("shared_savings_goals").update({ cover_path }).eq("id", goalId).select("id").single(),
  );
}
