import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { LedgerRow } from "@/components/ledger-row";
import { categoryIcon } from "@/features/transactions/category-icon";
import { formatDate, formatDateTime } from "@/lib/dates";
import type { PocketActivity } from "../types";

const moveIcons = { added: ArrowDownLeft, taken_out: ArrowUpRight, transfer: ArrowLeftRight };

export function PocketActivityList({ activity }: { activity: PocketActivity[] }) {
  return (
    <ul className="divide-y">
      {activity.map((item) => (
        <LedgerRow
          key={item.id}
          icon={item.kind in moveIcons ? moveIcons[item.kind as keyof typeof moveIcons] : categoryIcon(item.category_icon ?? "")}
          title={activityTitle(item)}
          details={
            <>
              {item.category_name && `${item.category_name} · `}
              <time dateTime={item.day}>{formatDate(item.day)}</time>
            </>
          }
          note={item.note}
          recorded={`Added ${formatDateTime(item.created_at)}`}
          cancelled={item.voided_at && `Voided ${formatDateTime(item.voided_at)}`}
          amount={item.amount}
        />
      ))}
    </ul>
  );
}

function activityTitle({ kind, amount, title, other_pocket_id, other_pocket_name }: PocketActivity) {
  if (kind === "added") return "Money added";
  if (kind === "taken_out") return "Money taken out";
  if (kind !== "transfer") return title;
  return (
    <>
      {amount > 0 ? "Transfer from " : "Transfer to "}
      <Link href={`/pockets/${other_pocket_id}`} className="underline-offset-4 hover:underline">
        {other_pocket_name}
      </Link>
    </>
  );
}
