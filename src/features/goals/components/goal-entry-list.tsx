import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { LedgerRow } from "@/components/ledger-row";
import { formatDate, formatDateTime } from "@/lib/dates";
import type { GoalEntry } from "../types";
import { GoalEntryActions } from "./goal-entry-actions";

export function GoalEntryList({ entries, showGoal = false }: { entries: GoalEntry[]; showGoal?: boolean }) {
  return (
    <ul className="divide-y">
      {entries.map((entry) => {
        const isDeposit = entry.type === "deposit";
        return (
          <LedgerRow
            key={entry.id}
            icon={isDeposit ? ArrowDownLeft : ArrowUpRight}
            title={
              <>
                {isDeposit ? "Deposit" : "Withdrawal"}
                {showGoal && (
                  <>
                    {isDeposit ? " to " : " from "}
                    <Link href={`/goals/${entry.goal_id}`} className="underline-offset-4 hover:underline">
                      {entry.goal_name}
                    </Link>
                  </>
                )}
              </>
            }
            details={<time dateTime={entry.entry_date}>{formatDate(entry.entry_date)}</time>}
            note={entry.note}
            recorded={`${entry.corrects_id ? "Correction added" : "Added"} ${formatDateTime(entry.created_at)}`}
            cancelled={
              entry.cancelled_at &&
              `${entry.status === "corrected" ? "Corrected" : "Reversed"} ${formatDateTime(entry.cancelled_at)}`
            }
            amount={isDeposit ? entry.amount : -entry.amount}
          >
            {entry.status === "recorded" && !entry.goal_archived ? <GoalEntryActions entry={entry} /> : null}
          </LedgerRow>
        );
      })}
    </ul>
  );
}
