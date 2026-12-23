import { z } from "zod";
import { recordId } from "../../lib/validation.ts";

export const MAX_QUESTION = 500;

export const questionSchema = z.object({
  /** Chosen by the browser. A chat that doesn't exist yet starts with this question. */
  chat: recordId,
  /** Only for a new chat. An existing one stays with what it is about. */
  space: recordId.nullable(),
  question: z.string().trim().min(1, "Type a question first.").max(MAX_QUESTION, `Keep it to ${MAX_QUESTION} characters.`),
});

/** An answer's extra parts as they are stored. Read back carefully: a person can write to their own chats. */
export const detailsSchema = z.object({
  points: z.array(z.string()),
  nextStep: z.string().nullable(),
  sources: z.array(z.object({ title: z.string(), period: z.string(), href: z.string().regex(/^\/(?!\/)/) })),
});

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  details: z.output<typeof detailsSchema> | null;
};

export type ChatSummary = { id: string; title: string; spaceId: string | null; spaceName: string | null; updatedAt: string };

export type OpenChat = { id: string; spaceId: string | null; messages: ChatMessage[] };

/** The first question, cut at a word to fit a list. */
export function chatTitle(question: string) {
  const line = question.replace(/\s+/g, " ").trim();
  return line.length <= 60 ? line : `${line.slice(0, 59).replace(/\s\S*$/, "")}…`;
}
