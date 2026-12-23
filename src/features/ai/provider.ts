/**
 * What POCKET asks of an AI model, whoever runs it. The model can only call the functions it is given: its
 * final answer is a function call too, so every reply has a shape that can be checked.
 * To support another provider, write one more `AiProvider` and choose it in `config.ts`.
 */
export type AiProvider = {
  reply(request: AiRequest): Promise<AiReply>;
};

export type AiFunction = {
  name: string;
  description: string;
  /** JSON Schema of the arguments. */
  parameters: Record<string, unknown>;
};

export type Turn =
  | { from: "user"; text: string; jpeg?: Uint8Array }
  | { from: "assistant"; text: string }
  /** The model's own steps, sent back exactly as they came. Only its provider reads them. */
  | { from: "model"; steps: unknown[] }
  | { from: "function"; callId: string; name: string; result: string; isError?: boolean };

export type AiRequest = {
  /** The app's instructions. Nothing a person typed or saved belongs here. */
  instructions: string;
  turns: Turn[];
  functions: AiFunction[];
  signal: AbortSignal;
};

export type AiCall = { id: string; name: string; input: unknown };

export type AiReply = {
  calls: AiCall[];
  steps: unknown[];
  tokensIn: number;
  tokensOut: number;
};

/** What people read when there is no answer, and the matching HTTP status. */
export const aiProblems = {
  "not-set-up": [503, "AI isn’t set up on this server yet."],
  "not-allowed": [403, "You haven’t turned this on. You can do that in Settings, under AI features."],
  "too-fast": [429, "That was a lot at once. Wait a minute, then try again."],
  "daily-limit": [429, "You’ve used all 100 AI requests of the last 24 hours. Try again later."],
  timeout: [504, "That took too long. Try again, or ask for less at once."],
  busy: [503, "The AI service is busy. Try again in a minute."],
  unavailable: [502, "The AI service can’t be reached. Try again in a minute."],
  invalid: [502, "The AI service didn’t give a usable answer. Try again, or ask in another way."],
} as const satisfies Record<string, [status: number, message: string]>;

/** Why there is no answer. Never carries what was sent or received. */
export class AiError extends Error {
  readonly reason: keyof typeof aiProblems;

  constructor(reason: AiError["reason"]) {
    super(`AI request failed: ${reason}`);
    this.reason = reason;
  }
}
