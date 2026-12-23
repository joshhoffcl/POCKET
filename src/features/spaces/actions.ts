"use server";

import { requireUser } from "@/features/auth/session";
import { type FormState, invalidFields } from "@/lib/form-state";
import { saveCover } from "@/lib/supabase/images";
import { saveResult } from "@/lib/supabase/save-result";
import { createClient } from "@/lib/supabase/server";
import { formValues, recordId } from "@/lib/validation";
import { newSpaceSchema, spaceSchema } from "./schemas";

/** The database makes whoever creates a space its owner. */
export async function createSpace(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = newSpaceSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.from("shared_spaces").insert(parsed.data);
  const result = saveResult(error, "Space created.", "The space wasn’t created.");
  if (result.status === "success" && !(await saveSpaceCover(parsed.data.id, formData))) {
    return { ...result, message: "Space created without its cover image. Add the image again from Settings." };
  }
  return result;
}

export async function updateSpace(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = spaceSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidFields(parsed.error);
  const { id, ...settings } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.from("shared_spaces").update(settings).eq("id", id).select("id").single();
  const result = saveResult(error, "Settings saved.", "Your changes weren’t saved.");
  if (result.status === "success" && !(await saveSpaceCover(id, formData))) {
    return { status: "error", message: "Everything but the cover image was saved. Choose the image again to retry." };
  }
  return result;
}

export async function archiveSpace(_: FormState, formData: FormData): Promise<FormState> {
  return setArchivedAt(formData, new Date().toISOString(), "Space archived.", "The space wasn’t archived.");
}

export async function restoreSpace(_: FormState, formData: FormData): Promise<FormState> {
  return setArchivedAt(formData, null, "Space restored.", "The space wasn’t restored.");
}

async function setArchivedAt(formData: FormData, archived_at: string | null, saved: string, failed: string) {
  await requireUser();
  const id = recordId.safeParse(formData.get("id"));
  if (!id.success) return { status: "error", message: "This no longer exists. Reload the page." } satisfies FormState;
  const supabase = await createClient();
  const { error } = await supabase.from("shared_spaces").update({ archived_at }).eq("id", id.data).select("id").single();
  return saveResult(error, saved, failed);
}

async function saveSpaceCover(id: string, formData: FormData) {
  const supabase = await createClient();
  return saveCover("space-covers", `${id}/cover`, formData, (cover_path) =>
    supabase.from("shared_spaces").update({ cover_path }).eq("id", id).select("id").single(),
  );
}
