import { Avatar } from "@/components/avatar";
import { nameOf } from "@/features/spaces/people";
import type { SpacePerson } from "@/features/spaces/types";
import { type Currency, formatMoney } from "@/lib/money";
import type { GoalContribution } from "../types";

/** What each person has in a goal: their deposits less their withdrawals. */
export function ContributionList({
  contributions,
  people,
  currency,
}: {
  contributions: GoalContribution[];
  people: Map<string, SpacePerson>;
  currency: Currency;
}) {
  return (
    <ul className="divide-y">
      {contributions.map(({ contributor_id, amount }) => {
        const person = people.get(contributor_id ?? "");
        return (
          <li key={contributor_id} className="flex items-center gap-3 py-3 text-sm first:pt-0 last:pb-0">
            <Avatar name={person?.full_name ?? "Former member"} photoUrl={person?.photoUrl ?? null} className="size-8" />
            <p className="min-w-0 flex-1 wrap-anywhere">{nameOf(people, contributor_id)}</p>
            <p className="shrink-0 font-medium tabular-nums">{formatMoney(amount, currency)}</p>
          </li>
        );
      })}
    </ul>
  );
}
