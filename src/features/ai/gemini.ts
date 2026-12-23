import { z } from "zod";
import { AiError, type AiProvider, type Turn } from "./provider.ts";

/** Enough for a long receipt and the model's own thinking. */
const MAX_OUTPUT_TOKENS = 8_000;

const interactionSchema = z.object({
  status: z.string(),
  steps: z.array(z.looseObject({ type: z.string() })).default([]),
  usage: z
    .object({
      total_input_tokens: z.int().nonnegative().catch(0),
      total_output_tokens: z.int().nonnegative().catch(0),
    })
    .catch({ total_input_tokens: 0, total_output_tokens: 0 }),
});

const functionCallSchema = z.object({
  type: z.literal("function_call"),
  id: z.string().min(1),
  name: z.string().min(1),
  arguments: z.record(z.string(), z.unknown()),
});

/**
 * Google's Gemini through its Interactions API. `store: false` keeps Google from saving the exchange for later
 * retrieval, so every request carries the whole conversation.
 */
export function gemini({ apiKey, model, url }: { apiKey: string; model: string; url: string }): AiProvider {
  return {
    async reply({ instructions, turns, functions, signal }) {
      let response: Response;
      let body: unknown;
      try {
        response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({
            model,
            store: false,
            system_instruction: instructions,
            input: turns.flatMap(toSteps),
            tools: functions.map((declaration) => ({ type: "function", ...declaration })),
            generation_config: { tool_choice: "any", thinking_level: "low", max_output_tokens: MAX_OUTPUT_TOKENS },
          }),
          cache: "no-store",
          signal,
        });
        body = await response.json().catch(() => null);
      } catch {
        throw new AiError(signal.aborted ? "timeout" : "unavailable");
      }
      if (!response.ok) {
        // The status only. An error's text can repeat what was sent.
        console.error("Gemini refused a request", { status: response.status });
        throw new AiError(
          response.status === 429
            ? "busy"
            : response.status === 401 || response.status === 403
              ? "not-set-up"
              : response.status >= 500
                ? "unavailable"
                : "invalid",
        );
      }
      const interaction = interactionSchema.safeParse(body);
      // Anything else, such as "incomplete" or "failed", may have been cut off or blocked.
      if (!interaction.success || !["completed", "requires_action"].includes(interaction.data.status)) {
        throw new AiError("invalid");
      }
      const { steps, usage } = interaction.data;
      const calls = z.array(functionCallSchema).safeParse(steps.filter(({ type }) => type === "function_call"));
      if (!calls.success) throw new AiError("invalid");
      return {
        calls: calls.data.map(({ id, name, arguments: input }) => ({ id, name, input })),
        steps,
        tokensIn: usage.total_input_tokens,
        tokensOut: usage.total_output_tokens,
      };
    },
  };
}

function toSteps(turn: Turn): unknown[] {
  switch (turn.from) {
    case "user":
      return [
        {
          type: "user_input",
          content: [
            { type: "text", text: turn.text },
            ...(turn.jpeg
              ? [{ type: "image", data: Buffer.from(turn.jpeg).toString("base64"), mime_type: "image/jpeg" }]
              : []),
          ],
        },
      ];
    case "assistant":
      return [{ type: "model_output", content: [{ type: "text", text: turn.text }] }];
    case "model":
      return turn.steps;
    case "function":
      return [
        {
          type: "function_result",
          call_id: turn.callId,
          name: turn.name,
          result: [{ type: "text", text: turn.result }],
          ...(turn.isError && { is_error: true }),
        },
      ];
  }
}
