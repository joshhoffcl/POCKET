"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/features/auth/session";
import type { FormState } from "@/lib/form-state";
import { saveResult } from "@/lib/supabase/save-result";
import { createClient } from "@/lib/supabase/server";
import { recordId } from "@/lib/validation";
import { type AiFeature, aiFeatures, CONSENT_VERSION } from "./features";

/** Saves every choice of the form. Whatever isn't ticked is off, also when something goes wrong halfway. */
export async function saveAiChoices(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const features = Object.keys(aiFeatures) as AiFeature[];
  const wanted = features.filter((feature) => formData.get(feature) === "on");
  // Questions about spaces are asked through the assistant.
  if (wanted.includes("shared") && !wanted.includes("assistant")) {
    return { status: "error", message: "Shared Spaces need the first choice too. Tick both, or untick Shared Spaces." };
  }
  const supabase = await createClient();
  const failed = "Your choices weren’t all saved.";
  const { data: current, error: readError } = await supabase.from("ai_consents").select("feature, version");
  if (readError) return saveResult(readError, "", failed);
  const isCurrent = (feature: string) => current.some((row) => row.feature === feature && row.version >= CONSENT_VERSION);
  const withdrawn = features.filter((feature) => !wanted.includes(feature) || !isCurrent(feature));
  const agreed = wanted.filter((feature) => !isCurrent(feature));
  const removed = await supabase.from("ai_consents").delete().in("feature", withdrawn);
  if (removed.error || agreed.length === 0) {
    return saveResult(removed.error, wanted.length ? "Your AI choices are saved." : "AI features are off.", failed);
  }
  const { error } = await supabase
    .from("ai_consents")
    .insert(agreed.map((feature) => ({ feature, version: CONSENT_VERSION })));
  return saveResult(error, "Your AI choices are saved.", failed);
}

export async function deleteChat(_: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const id = recordId.safeParse(formData.get("id"));
  if (!id.success) return { status: "error", message: "This chat no longer exists. Reload the page." };
  const supabase = await createClient();
  const { error } = await supabase.from("ai_conversations").delete().eq("id", id.data);
  if (!error) revalidatePath("/assistant");
  return saveResult(error, "Chat deleted.", "The chat wasn’t deleted.");
}

export async function deleteAllChats(): Promise<FormState> {
  const { id } = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("ai_conversations").delete().eq("user_id", id);
  return saveResult(error, "All chats deleted.", "Your chats weren’t deleted.");
}
