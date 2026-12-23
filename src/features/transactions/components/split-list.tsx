import { Avatar } from "@/components/avatar";
import { nameOf } from "@/features/spaces/people";
import { permissions } from "@/features/spaces/permissions";
import type { SpacePerson, SpaceSummary } from "@/features/spaces/types";
import { formatMoney } from "@/lib/money";
import type { SharedTransaction, SplitBalance } from "../types";
import { SettleButton } from "./settle-button";
import { lowerYou } from "./shared-transaction-list";

/** Each person's share of an expense and what is left of it. */
export function SplitList({
  transaction,
  split,
  people,
  space,
}: {
  transaction: SharedTransaction;
  split: SplitBalance[];
  people: Map<string, SpacePerson>;
  space: SpaceSummary;
}) {
  const { canManage, canRecord } = permissions(space);
  const isMe = (id: string | null) => people.get(id ?? "")?.isMe ?? false;
  const payer = lowerYou(nameOf(people, transaction.paid_by));
  return (
    <ul className="divide-y">
      {split.map((part) => {
        const person = people.get(part.member_id ?? "");
        const isPayer = part.member_id === transaction.paid_by;
        const canSettle =
          part.outstanding > 0 &&
          part.member_id !== null &&
          (canManage || (canRecord && (isMe(part.member_id) || isMe(transaction.paid_by))));
        return (
          <li key={part.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3.5 first:pt-0 last:pb-0">
            <Avatar name={person?.full_name ?? "Former member"} photoUrl={person?.photoUrl ?? null} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-4 text-sm font-medium">
                <p className="min-w-0 wrap-anywhere">{nameOf(people, part.member_id)}</p>
                <p className="shrink-0 tabular-nums">{formatMoney(part.share, space.currency)}</p>
              </div>
              <p className="text-[0.8125rem] text-muted-foreground tabular-nums">
                {isPayer
                  ? "Paid the expense"
                  : transaction.voided_at
                    ? "Voided, so nothing is owed"
                    : part.outstanding === 0
                      ? `Settled with ${payer}`
                      : part.settled > 0
                        ? `Settled ${formatMoney(part.settled, space.currency)}, still owes ${payer} ${formatMoney(part.outstanding, space.currency)}`
                        : `Owes ${payer} ${formatMoney(part.outstanding, space.currency)}`}
              </p>
            </div>
            {canSettle && (
              <SettleButton
                transaction={transaction}
                part={part}
                space={space}
                name={isMe(part.member_id) ? null : nameOf(people, part.member_id)}
                payer={payer}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}
