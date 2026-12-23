import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { LedgerRow } from "@/components/ledger-row";
import { nameOf } from "@/features/spaces/people";
import { permissions } from "@/features/spaces/permissions";
import type { SpacePerson, SpaceSummary } from "@/features/spaces/types";
import { formatDate, formatDateTime } from "@/lib/dates";
import type { SharedGoalEntry } from "../types";
import { GoalEntryActions } from "./goal-entry-actions";

/** Everyone's deposits and withdrawals in one goal. People fix their own, owners and admins fix any. */
export function SharedEntryList({
  entries,
  people,
  space,
}: {
  entries: SharedGoalEntry[];
  people: Map<string, SpacePerson>;
  space: SpaceSummary;
}) {
  const { canManage, canRecord } = permissions(space);
  return (
    <ul className="divide-y">
      {entries.map((entry) => {
        const isDeposit = entry.type === "deposit";
        const isMine = people.get(entry.contributor_id ?? "")?.isMe ?? false;
        const canFix = entry.status === "recorded" && !entry.goal_archived && (canManage || (canRecord && isMine));
        const recorder = entry.created_by === entry.contributor_id ? "" : ` by ${nameOf(people, entry.created_by)}`;
        return (
          <LedgerRow
            key={entry.id}
            icon={isDeposit ? ArrowDownLeft : ArrowUpRight}
            title={nameOf(people, entry.contributor_id)}
            details={
              <>
                {isDeposit ? "Deposit" : "Withdrawal"}, <time dateTime={entry.entry_date}>{formatDate(entry.entry_date)}</time>
              </>
            }
            note={entry.note}
            recorded={`${entry.corrects_id ? "Correction added" : "Added"}${recorder} ${formatDateTime(entry.created_at)}`}
            cancelled={
              entry.cancelled_at &&
              `${entry.status === "corrected" ? "Corrected" : "Reversed"} ${formatDateTime(entry.cancelled_at)}`
            }
            amount={isDeposit ? entry.amount : -entry.amount}
            currency={space.currency}
          >
            {canFix ? <GoalEntryActions entry={entry} space={space} /> : null}
          </LedgerRow>
        );
      })}
    </ul>
  );
}
