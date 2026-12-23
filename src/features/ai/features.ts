/** Raise this when the words below change in meaning. Everyone is then asked again. */
export const CONSENT_VERSION = 1;

export type AiFeature = "assistant" | "shared" | "receipts" | "suggestions";

/** What each choice covers, in the words people agree to. The same names are a check constraint on `ai_consents`. */
export const aiFeatures: Record<AiFeature, { label: string; sent: string }> = {
  assistant: {
    label: "Answer questions about my own records",
    sent: "Your question, the earlier messages of the same chat, and the figures needed to answer it: totals by period and category, and your goals, budgets and pockets with their names. Titles of single transactions go along only when you ask about recent activity or repeated payments.",
  },
  shared: {
    label: "Also answer questions about my Shared Spaces",
    sent: "The group’s totals, goals and budgets with their names, for a space you choose and are a member of. Never who paid or added what, and never anyone’s personal records.",
  },
  receipts: {
    label: "Read my receipts",
    sent: "The photo of a receipt, with everything printed on it, each time you press Read receipt. Crop out what you don’t want to share, such as a card number.",
  },
  suggestions: {
    label: "Explain my suggestions",
    sent: "The one suggestion you ask about: its amounts, dates and what they were worked out from, with the name of the goal or budget.",
  },
};
