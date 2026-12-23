import { Target } from "lucide-react";
import Link from "next/link";
import { AmountProgress } from "@/components/amount-progress";
import { EmptyState } from "@/components/empty-state";
import { buttonVariants } from "@/components/ui/button";
import type { DashboardGoal } from "@/features/dashboard/get-dashboard";
import { today } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { deadline } from "./goal-card";

/** The short list on the dashboard, without actions. */
export function GoalList({ goals }: { goals: DashboardGoal[] }) {
  if (goals.length === 0) {
    return (
      <EmptyState
        icon={Target}
        title="No active goals"
        description="Set a target, record what you put aside, and follow your progress here."
      >
        <Link href="/goals" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
          Set up a goal
        </Link>
      </EmptyState>
    );
  }
  return (
    <ul className="space-y-6">
      {goals.map((goal) => (
        <li key={goal.id}>
          <AmountProgress label={goal.name} href={`/goals/${goal.id}`} amount={goal.balance} target={goal.target_amount}>
            <span>{deadline(goal, today())}</span>
          </AmountProgress>
        </li>
      ))}
    </ul>
  );
}
