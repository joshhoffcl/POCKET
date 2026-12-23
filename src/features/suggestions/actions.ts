"use server";

import { type Answer, answerQuestion } from "@/features/ai/assistant";
import { suggestionInstructions } from "@/features/ai/instructions";
import { AiError, aiProblems } from "@/features/ai/provider";
import { withAi } from "@/features/ai/request";
import { requireUser } from "@/features/auth/session";
import { today } from "@/lib/dates";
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

/** Has the AI put one suggestion in other words. The figures are worked out here again, never taken from the browser. */
export async function explainSuggestion(key: string): Promise<{ answer: Answer } | { problem: string }> {
  await requireUser();
  const { current, dismissed } = await getSuggestions();
  const suggestion = [...current, ...dismissed].find((one) => one.key === key);
  if (!suggestion) return { problem: gone };
  const { title, explanation, figures, period, step, assumptions } = suggestion;
  try {
    const answer = await withAi("suggestions", [], ({ provider, signal, onUse }) =>
      answerQuestion({
        provider,
        signal,
        onUse,
        instructions: suggestionInstructions(today()),
        question: "Explain this suggestion.",
        given: [{ title, period, href: step.href, rows: figures, notes: [explanation, step.text, ...assumptions] }],
      }),
    );
    return { answer };
  } catch (error) {
    if (!(error instanceof AiError)) throw error;
    return { problem: aiProblems[error.reason][1] };
  }
}
