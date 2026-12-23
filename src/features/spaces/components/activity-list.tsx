import { Avatar } from "@/components/avatar";
import { goalCategories } from "@/features/goals/schemas";
import { formatDate, formatDateTime } from "@/lib/dates";
import { type Currency, formatMoney } from "@/lib/money";
import { type SplitMethod, splitMethods } from "@/features/transactions/split";
import { nameOf } from "../people";
import { spaceTypes } from "../schemas";
import type { SpaceActivity, SpacePerson } from "../types";

/** Labels for the edited columns the log can hold. */
const fields: Record<string, string> = {
  name: "Name",
  type: "Type",
  description: "Description",
  cover_path: "Cover image",
  icon: "Icon",
  category: "Category",
  target_amount: "Target",
  target_date: "Target date",
  amount: "Amount",
  entry_date: "Date",
  title: "Title",
  occurred_on: "Date",
  paid_by: "Paid by",
  notes: "Notes",
  split: "Split",
  period: "Period",
  starts_on: "First day",
  ends_on: "Last day",
  note: "Note",
};

/** Newest first. Someone who left keeps their name, and a deleted account shows as a former member. */
export function ActivityList({
  activity,
  people,
  currency,
}: {
  activity: SpaceActivity[];
  people: Map<string, SpacePerson>;
  currency: Currency;
}) {
  return (
    <ul className="divide-y">
      {activity.map((item) => {
        const actor = people.get(item.actor_id ?? "");
        const name = actor?.full_name ?? "Former member";
        return (
          <li key={item.id} className="flex items-start gap-3 py-3.5 first:pt-0 last:pb-0">
            <Avatar name={name} photoUrl={actor?.photoUrl ?? null} className="size-8" />
            <div className="min-w-0 flex-1 text-sm">
              <div className="flex items-baseline justify-between gap-4">
                <p className="min-w-0 wrap-anywhere">
                  <span className="font-medium">{nameOf(people, item.actor_id)}</span> {item.description}
                </p>
                {item.amount !== null && (
                  <p className="shrink-0 font-medium tabular-nums">{formatMoney(item.amount, currency)}</p>
                )}
              </div>
              {Object.entries(item.changes ?? {}).map(([field, change]) => (
                <p key={field} className="text-[0.8125rem] wrap-anywhere text-muted-foreground">
                  {describe(field, change, currency)}
                </p>
              ))}
              <p className="text-[0.8125rem] text-muted-foreground">{formatDateTime(item.created_at)}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function describe(field: string, { from, to }: { from: unknown; to: unknown }, currency: Currency): string {
  const label = fields[field] ?? field;
  if (field === "icon") return "Icon changed";
  if (field === "cover_path") return `${label} ${to === null ? "removed" : from === null ? "added" : "changed"}`;
  const show = (value: unknown) => {
    if (value === null || value === "") return "none";
    if (field === "split") return describeSplit(value as SplitSnapshot, currency);
    if (typeof value === "number") return formatMoney(value, currency);
    if (field === "type" && typeof value === "string" && Object.hasOwn(spaceTypes, value)) {
      return spaceTypes[value as keyof typeof spaceTypes];
    }
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDate(value);
    if (field === "category" && typeof value === "string" && Object.hasOwn(goalCategories, value)) {
      return goalCategories[value as keyof typeof goalCategories];
    }
    return String(value);
  };
  return `${label}: ${show(from)} to ${show(to)}`;
}

/** A split as the log keeps it, so it still reads right after people leave. */
type SplitSnapshot = { method: SplitMethod; shares: { name: string; share: number }[] };

function describeSplit({ method, shares }: SplitSnapshot, currency: Currency): string {
  const parts = shares.map(({ name, share }) => `${name} ${formatMoney(share, currency)}`);
  return `${splitMethods[method].toLowerCase()} (${parts.join(", ")})`;
}
