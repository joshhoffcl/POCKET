import { ArrowLeftRight } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { LedgerRow } from "@/components/ledger-row";
import { buttonVariants } from "@/components/ui/button";
import type { DashboardTransaction } from "@/features/dashboard/get-dashboard";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { categoryIcon } from "../category-icon";

/** The short list on the dashboard, without actions. */
export function TransactionList({ transactions }: { transactions: DashboardTransaction[] }) {
  if (transactions.length === 0) {
    return (
      <EmptyState
        icon={ArrowLeftRight}
        title="No transactions yet"
        description="The latest income and expenses you record show up here."
      >
        <Link href="/transactions" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
          Record a transaction
        </Link>
      </EmptyState>
    );
  }
  return (
    <ul className="divide-y">
      {transactions.map(({ id, type, title, amount, occurred_on, category, pocket }) => (
        <LedgerRow
          key={id}
          icon={categoryIcon(category.icon)}
          title={title}
          details={
            <>
              {category.name} · <time dateTime={occurred_on}>{formatDate(occurred_on)}</time>
              {pocket && ` · ${type === "income" ? "Into" : "From"} ${pocket.name}`}
            </>
          }
          amount={type === "income" ? amount : -amount}
        />
      ))}
    </ul>
  );
}
