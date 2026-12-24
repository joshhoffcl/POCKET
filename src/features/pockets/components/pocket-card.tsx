import Link from "next/link";
import { formatPeso, percentOf } from "@/lib/money";
import type { PocketOption, PocketSummary } from "../types";
import { PocketActions } from "./pocket-actions";
import { PocketIcon } from "./pocket-icon";

export function PocketCard({
  pocket,
  pockets,
  unassigned,
}: {
  pocket: PocketSummary;
  pockets: PocketOption[];
  unassigned: number;
}) {
  return (
    <li className="flex gap-4 rounded-2xl bg-card p-5">
      <PocketIcon pocket={pocket} />
      <div className="min-w-0 flex-1 text-[0.8125rem] text-muted-foreground tabular-nums">
        <h3 className="text-sm font-medium wrap-anywhere text-foreground">
          <Link href={`/pockets/${pocket.id}`} className="py-3 underline-offset-4 hover:underline">
            {pocket.name}
          </Link>
        </h3>
        <p className="text-xl font-semibold tracking-tight wrap-anywhere text-foreground">{formatPeso(pocket.balance)}</p>
        <p className="mt-1">
          {formatPeso(pocket.allocated)} put in, {formatPeso(pocket.spent)} spent
        </p>
        {pocket.target_amount && (
          <p>
            {percentOf(Math.max(pocket.balance, 0), pocket.target_amount)}% of its {formatPeso(pocket.target_amount)} target
          </p>
        )}
      </div>
      <div className="-mt-3 -mr-3">
        <PocketActions pocket={pocket} pockets={pockets} unassigned={unassigned} />
      </div>
    </li>
  );
}
