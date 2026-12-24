import { WalletCards } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { buttonVariants } from "@/components/ui/button";
import type { DashboardPocket } from "@/features/dashboard/get-dashboard";
import { formatPeso } from "@/lib/money";
import { cn } from "@/lib/utils";
import { PocketIcon } from "./pocket-icon";

/** The short list on the dashboard, without actions. */
export function PocketList({ pockets, unassigned }: { pockets: DashboardPocket[]; unassigned: number }) {
  if (pockets.length === 0) {
    return (
      <EmptyState
        icon={WalletCards}
        title="No pockets yet"
        description="Set money aside for groceries, bills or anything else you plan for."
      >
        <Link href="/pockets" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
          Create a pocket
        </Link>
      </EmptyState>
    );
  }
  return (
    <div className="text-sm tabular-nums">
      <ul className="space-y-4">
        {pockets.map((pocket) => (
          <li key={pocket.id} className="flex items-center gap-3 font-medium">
            <PocketIcon pocket={pocket} className="size-10" />
            <Link href={`/pockets/${pocket.id}`} className="-my-3 min-w-0 flex-1 py-3 wrap-anywhere underline-offset-4 hover:underline">
              {pocket.name}
            </Link>
            <span className="shrink-0">{formatPeso(pocket.balance)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 flex justify-between gap-4 border-t pt-4">
        <span className="text-muted-foreground">Not in a pocket or goal</span>
        <span className="font-medium">{formatPeso(unassigned)}</span>
      </p>
    </div>
  );
}
