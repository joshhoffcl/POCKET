import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { RoundIcon } from "@/components/item-icon";
import { type Currency, formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

/** One movement of money. Cancelled ones stay, struck through and labelled, so a history always adds up. */
export function LedgerRow({
  icon,
  title,
  details,
  note,
  recorded,
  cancelled,
  amount,
  currency = "PHP",
  children,
}: {
  icon: LucideIcon;
  title: ReactNode;
  details: ReactNode;
  note?: string;
  /** When it was added, for lists that show it. */
  recorded?: string;
  /** What happened to it, such as "Voided Dec 23". Replaces `recorded`. */
  cancelled?: string | null;
  /** Integer centavos. Positive is money in, negative is money out. */
  amount: number;
  currency?: Currency;
  /** The action menu. */
  children?: ReactNode;
}) {
  return (
    <li className="flex items-start gap-3 py-3.5 first:pt-0 last:pb-0">
      <RoundIcon icon={icon} className="size-10" />
      <div className="min-w-0 flex-1 text-[0.8125rem] text-muted-foreground">
        <div className="flex items-baseline justify-between gap-4 text-sm text-foreground">
          <p className="min-w-0 font-medium wrap-anywhere">{title}</p>
          <p
            className={cn(
              "shrink-0 tabular-nums",
              amount > 0 ? "font-semibold" : "font-medium",
              cancelled && "text-muted-foreground line-through",
            )}
          >
            {formatMoney(amount, currency, { signed: true })}
          </p>
        </div>
        <p className="wrap-anywhere">{details}</p>
        {note && <p className="wrap-anywhere whitespace-pre-line">{note}</p>}
        {cancelled ? <p className="font-medium text-foreground">{cancelled}</p> : recorded && <p>{recorded}</p>}
      </div>
      {children !== undefined && <div className="-mt-3 -mr-2 w-11 shrink-0">{children}</div>}
    </li>
  );
}
