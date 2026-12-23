import Image from "next/image";
import type { ReactNode } from "react";
import { AmountProgress } from "@/components/amount-progress";
import { ItemIcon } from "@/components/item-icon";
import { formatDate } from "@/lib/dates";
import { type Currency, formatMoney } from "@/lib/money";
import type { GoalSummary, GoalWithCover } from "../types";
import { GoalActions } from "./goal-actions";

/** A personal goal, unless a space's page passes its own link, currency and actions. */
export function GoalCard({
  goal,
  today,
  href = `/goals/${goal.id}`,
  currency = "PHP",
  actions = <GoalActions goal={goal} />,
}: {
  goal: GoalWithCover;
  today: string;
  href?: string;
  currency?: Currency;
  actions?: ReactNode;
}) {
  return (
    <li className="flex gap-4 rounded-2xl bg-card p-5">
      {goal.coverUrl ? (
        <Image
          src={goal.coverUrl}
          alt=""
          width={44}
          height={44}
          unoptimized
          className="size-11 shrink-0 rounded-full object-cover"
        />
      ) : (
        <ItemIcon name={goal.icon} />
      )}
      <div className="min-w-0 flex-1">
        <AmountProgress
          label={goal.name}
          href={href}
          amount={goal.balance}
          target={goal.target_amount}
          currency={currency}
        >
          <span>{goal.remaining > 0 ? `${formatMoney(goal.remaining, currency)} to go` : "Target reached"}</span>
        </AmountProgress>
        <p className="mt-0.5 flex flex-wrap justify-between gap-x-4 gap-y-0.5 text-[0.8125rem] text-muted-foreground">
          <span>{deadline(goal, today)}</span>
          <span>Started {formatDate(goal.created_at)}</span>
        </p>
      </div>
      <div className="-mt-3 -mr-3">{actions}</div>
    </li>
  );
}

/** A date that has passed only matters while the goal is still open. */
export function deadline(goal: Pick<GoalSummary, "target_date" | "status">, today: string): string {
  if (!goal.target_date) return "No target date";
  const isLate = goal.status === "active" && goal.target_date < today;
  return `${isLate ? "Was due" : "Due"} ${formatDate(goal.target_date)}`;
}
