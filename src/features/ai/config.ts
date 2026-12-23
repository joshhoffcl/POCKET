import "server-only";
import { gemini } from "./gemini";
import type { AiProvider } from "./provider";

/** Null until a key is set. The AI pages then say so, and nothing pretends to work. */
export function getProvider(): AiProvider | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return gemini({
    apiKey,
    model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
    // The tests point this at a stand-in for Google.
    url: process.env.GEMINI_API_URL || "https://generativelanguage.googleapis.com/v1beta/interactions",
  });
}

export const isAiSetUp = () => Boolean(process.env.GEMINI_API_KEY);
