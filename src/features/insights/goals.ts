import type { GoalInsight } from "./types.ts";

/** What goals hold together against their targets. Extra money in one goal doesn't fill another. */
export function goalCompletion(goals: Pick<GoalInsight, "balance" | "target_amount">[]) {
  return {
    held: goals.reduce((sum, { balance, target_amount }) => sum + Math.min(balance, target_amount), 0),
    targets: goals.reduce((sum, { target_amount }) => sum + target_amount, 0),
  };
}
