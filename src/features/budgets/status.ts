export type BudgetStatus = "on-track" | "near-limit" | "over";

const NEAR_LIMIT = 0.85;

export function budgetStatus({ spent, limit }: { spent: number; limit: number }): BudgetStatus {
  if (spent > limit) return "over";
  return spent >= limit * NEAR_LIMIT ? "near-limit" : "on-track";
}
