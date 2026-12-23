import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getProvider } from "./config";
import { type AiFeature, CONSENT_VERSION } from "./features";
import { AiError, type AiProvider } from "./provider";

/** All replies of one request together. */
const TIMEOUT_MS = 50_000;

/**
 * The only way to the AI provider. The database first checks that the signed-in person said yes to `feature`
 * and everything in `needs`, and is within the limits. Afterwards it records whether it worked and how much
 * was used, never what was said.
 */
export async function withAi<Result>(
  feature: AiFeature,
  needs: AiFeature[],
  run: (ai: { provider: AiProvider; signal: AbortSignal; onUse: (tokensIn: number, tokensOut: number) => void }) => Promise<Result>,
): Promise<Result> {
  const provider = getProvider();
  if (!provider) throw new AiError("not-set-up");
  const supabase = await createClient();
  const { data: request, error } = await supabase.rpc("begin_ai_request", {
    feature,
    needs,
    consent_version: CONSENT_VERSION,
  });
  if (error) {
    const refusals: Record<string, AiError["reason"]> = {
      ai_not_allowed: "not-allowed",
      ai_too_fast: "too-fast",
      ai_daily_limit: "daily-limit",
    };
    if (Object.hasOwn(refusals, error.message)) throw new AiError(refusals[error.message]);
    throw new Error(`Could not start an AI request (${error.code})`);
  }
  let [tokensIn, tokensOut, answered] = [0, 0, false];
  try {
    const result = await run({
      provider,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      onUse(more, moreOut) {
        tokensIn += more;
        tokensOut += moreOut;
      },
    });
    answered = true;
    return result;
  } finally {
    await supabase.rpc("finish_ai_request", { request, answered, tokens_in: tokensIn, tokens_out: tokensOut });
  }
}
