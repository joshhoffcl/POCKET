"use client";

import { CircleAlert, LoaderCircle } from "lucide-react";
import { useTransition } from "react";
import { RoundIcon } from "@/components/item-icon";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { categoryIcon } from "@/features/transactions/category-icon";
import { TransactionForm } from "@/features/transactions/components/transaction-form";
import { announce } from "@/lib/connection";
import { formatDate } from "@/lib/dates";
import { formatPeso } from "@/lib/money";
import { recordDueItem, skipDueItem } from "../actions";
import type { DueItem } from "../types";
import type { RecurringOptions } from "./recurring-form";

const problems: Record<NonNullable<DueItem["problem"]>, string> = {
  insufficient_pocket_balance: "It wasn’t recorded automatically, because its pocket doesn’t hold enough.",
  pocket_archived: "It wasn’t recorded automatically, because its pocket is archived.",
  other: "It couldn’t be recorded automatically.",
};

/** Planned days that have come. None of them counts until it is recorded. */
export function DueList({ items, options }: { items: DueItem[]; options: RecurringOptions }) {
  return (
    <ul className="divide-y">
      {items.map((item) => (
        <DueRow key={item.id} item={item} options={options} />
      ))}
    </ul>
  );
}

function DueRow({ item: { id, due_on, problem, recurring }, options }: { item: DueItem; options: RecurringOptions }) {
  const dialog = useDialog("record");
  const [isSkipping, startSkipping] = useTransition();
  const { type, title, amount, category, ...rest } = recurring;
  const name = `${title}, due ${formatDate(due_on)}`;
  const skip = () => startSkipping(() => announce(skipDueItem(id)));
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-3">
        <RoundIcon icon={categoryIcon(category.icon)} className="size-10" />
        <div className="min-w-0 flex-1 basis-40 text-[0.8125rem] text-muted-foreground">
          <div className="flex items-baseline justify-between gap-4 text-sm text-foreground">
            <p className="min-w-0 font-medium wrap-anywhere">{title}</p>
            <p className="shrink-0 font-medium tabular-nums">
              {formatPeso(type === "income" ? amount : -amount, { signed: true })}
            </p>
          </div>
          <p>
            {category.name} · Due <time dateTime={due_on}>{formatDate(due_on)}</time>
          </p>
          {problem && (
            <p className="mt-1 flex gap-1.5 font-medium text-foreground">
              <CircleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
              {problems[problem]}
            </p>
          )}
        </div>
        <div className="flex w-full gap-2 pl-13 sm:w-auto sm:pl-0">
          <Button variant="outline" className="h-11 flex-1 px-4 sm:flex-none" onClick={() => dialog.show("record")}>
            Check and record
            <span className="sr-only">: {name}</span>
          </Button>
          <Button variant="ghost" className="h-11 px-4" disabled={isSkipping} onClick={skip}>
            {isSkipping && <LoaderCircle aria-hidden="true" className="animate-spin" />}
            Skip
            <span className="sr-only">: {name}</span>
          </Button>
        </div>
      </div>
      <Dialog
        open={dialog.open}
        onOpenChange={dialog.setOpen}
        title={type === "income" ? "Record this income" : "Record this expense"}
        description="Change anything that was different this time."
      >
        <TransactionForm
          key={dialog.key}
          transaction={{ id, type, title, amount, occurred_on: due_on, ...rest }}
          action={recordDueItem}
          submitLabel={type === "income" ? "Record income" : "Record expense"}
          isTypeFixed
          {...options}
          onClose={dialog.close}
        />
      </Dialog>
    </li>
  );
}
