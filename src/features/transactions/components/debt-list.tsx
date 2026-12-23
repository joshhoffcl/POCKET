import { ArrowRight } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { nameOf } from "@/features/spaces/people";
import type { SpacePerson } from "@/features/spaces/types";
import { type Currency, formatMoney } from "@/lib/money";
import type { Debt } from "../types";
import { lowerYou } from "./shared-transaction-list";

/** Who owes whom, added up over every open split. */
export function DebtList({
  debts,
  people,
  currency,
}: {
  debts: Debt[];
  people: Map<string, SpacePerson>;
  currency: Currency;
}) {
  return (
    <ul className="divide-y">
      {debts.map((debt) => {
        const [from, to] = [debt.from_member, debt.to_member].map((id) => people.get(id ?? ""));
        return (
          <li
            key={`${debt.from_member} ${debt.to_member}`}
            className="flex items-center gap-3 py-3.5 text-sm first:pt-0 last:pb-0"
          >
            <div className="flex shrink-0 items-center gap-1">
              <Avatar name={from?.full_name ?? "Former member"} photoUrl={from?.photoUrl ?? null} className="size-8" />
              <ArrowRight aria-hidden="true" className="size-4 text-muted-foreground" />
              <Avatar name={to?.full_name ?? "Former member"} photoUrl={to?.photoUrl ?? null} className="size-8" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-medium wrap-anywhere">
                {nameOf(people, debt.from_member)} {from?.isMe ? "owe" : "owes"} {lowerYou(nameOf(people, debt.to_member))}
              </p>
              <p className="text-[0.8125rem] text-muted-foreground">
                {debt.expenses === 1 ? "From 1 expense" : `From ${debt.expenses} expenses`}
              </p>
            </div>
            <p className="shrink-0 font-semibold tabular-nums">{formatMoney(debt.amount, currency)}</p>
          </li>
        );
      })}
    </ul>
  );
}
