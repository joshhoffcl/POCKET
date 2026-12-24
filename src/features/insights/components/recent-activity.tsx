import { PiggyBank } from "lucide-react";
import Link from "next/link";
import { LedgerRow } from "@/components/ledger-row";
import { categoryIcon } from "@/features/transactions/category-icon";
import { formatDate } from "@/lib/dates";
import type { RecentItem } from "../types";

export function RecentActivity({ items }: { items: RecentItem[] }) {
  return (
    <ul className="divide-y">
      {items.map(({ id, kind, title, detail, icon, goal_id, amount, day }) => (
        <LedgerRow
          key={id}
          icon={goal_id ? PiggyBank : categoryIcon(icon)}
          title={
            goal_id ? (
              <Link href={`/goals/${goal_id}`} className="py-3 underline-offset-4 hover:underline">
                {title}
              </Link>
            ) : (
              title
            )
          }
          details={
            <>
              {detail ?? (kind === "deposit" ? "Added to goal" : "Taken out of goal")} ·{" "}
              <time dateTime={day}>{formatDate(day)}</time>
            </>
          }
          amount={kind === "income" || kind === "deposit" ? amount : -amount}
        />
      ))}
    </ul>
  );
}
