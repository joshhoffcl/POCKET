"use server";

import { requireUser } from "@/features/auth/session";
import type { FormState } from "@/lib/form-state";
import { saveResult } from "@/lib/supabase/save-result";
import { createClient } from "@/lib/supabase/server";
import { getSuggestions } from "./data";

const gone = "This suggestion no longer applies. Reload the page.";

export async function dismissSuggestion(key: string): Promise<FormState> {
  await requireUser();
  // Only what is really suggested, so nothing else ends up in the table.
  if (!(await getSuggestions()).current.some((one) => one.key === key)) return { status: "error", message: gone };
  const supabase = await createClient();
  const { error } = await supabase.from("suggestion_dismissals").insert({ key });
  return saveResult(error, "Dismissed. You can bring it back at the bottom of this page.", "The suggestion wasn’t dismissed.");
}

export async function restoreSuggestion(key: string): Promise<FormState> {
  const { id } = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("suggestion_dismissals").delete().eq("user_id", id).eq("key", String(key));
  return saveResult(error, "The suggestion is back.", "The suggestion didn’t come back.");
}
