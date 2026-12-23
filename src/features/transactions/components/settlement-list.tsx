import { HandCoins } from "lucide-react";
import { RoundIcon } from "@/components/item-icon";
import { nameOf } from "@/features/spaces/people";
import { permissions } from "@/features/spaces/permissions";
import type { SpacePerson, SpaceSummary } from "@/features/spaces/types";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { Settlement } from "../types";
import { CancelSettlement } from "./cancel-settlement";
import { lowerYou } from "./shared-transaction-list";

/** Who paid whom back for one expense. Cancelled settlements stay, struck through. */
export function SettlementList({
  settlements,
  people,
  space,
}: {
  settlements: Settlement[];
  people: Map<string, SpacePerson>;
  space: SpaceSummary;
}) {
  const { canManage, canRecord } = permissions(space);
  const isMe = (id: string | null) => people.get(id ?? "")?.isMe ?? false;
  return (
    <ul className="divide-y">
      {settlements.map((settlement) => {
        const amount = formatMoney(settlement.amount, space.currency);
        const names = `${nameOf(people, settlement.from_member)} paid ${lowerYou(nameOf(people, settlement.to_member))}`;
        const canCancel =
          !settlement.cancelled_at &&
          (canManage || (canRecord && (isMe(settlement.from_member) || isMe(settlement.to_member))));
        return (
          <li key={settlement.id} className="flex items-start gap-3 py-3.5 first:pt-0 last:pb-0">
            <RoundIcon icon={HandCoins} className="size-10" />
            <div className="min-w-0 flex-1 text-[0.8125rem] text-muted-foreground">
              <div className="flex items-baseline justify-between gap-4 text-sm font-medium text-foreground">
                <p className="min-w-0 wrap-anywhere">{names}</p>
                <p className={cn("shrink-0 tabular-nums", settlement.cancelled_at && "text-muted-foreground line-through")}>
                  {amount}
                </p>
              </div>
              <p>
                <time dateTime={settlement.settled_on}>{formatDate(settlement.settled_on)}</time> · Recorded by{" "}
                {lowerYou(nameOf(people, settlement.created_by))}
              </p>
              {settlement.note && <p className="wrap-anywhere">{settlement.note}</p>}
              {settlement.cancelled_at && (
                <p className="font-medium text-foreground">
                  Cancelled by {lowerYou(nameOf(people, settlement.cancelled_by))} {formatDateTime(settlement.cancelled_at)}
                </p>
              )}
            </div>
            <div className="-mt-3 -mr-2 w-11 shrink-0">
              {canCancel && <CancelSettlement id={settlement.id} label={`${amount}, ${names}`} />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
