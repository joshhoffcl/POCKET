import { AmountProgress } from "@/components/amount-progress";
import { type Currency, formatMoney } from "@/lib/money";
import type { GoalInsight } from "../types";

type Goal = Pick<GoalInsight, "id" | "name" | "status" | "balance" | "target_amount" | "remaining">;

/** Goals side by side, the furthest along first. */
export function GoalsCompared({ goals, base, currency }: { goals: Goal[]; /** Where a goal's page is. */ base: string; currency?: Currency }) {
  return (
    <ul className="space-y-6">
      {goals.map(({ id, name, balance, target_amount, remaining, status }) => (
        <li key={id}>
          <AmountProgress label={name} href={`${base}/${id}`} amount={balance} target={target_amount} currency={currency}>
            <span>{status === "completed" ? "Completed" : `${formatMoney(remaining, currency ?? "PHP")} to go`}</span>
          </AmountProgress>
        </li>
      ))}
    </ul>
  );
}
