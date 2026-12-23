import type { ComponentProps } from "react";
import { type Currency, currencySymbol } from "@/lib/money";
import { cn } from "@/lib/utils";
import { TextField } from "./text-field";

/** Takes a typed amount. The server turns it into centavos with `pesoAmount`. */
export function MoneyField({
  currency = "PHP",
  className,
  ...props
}: ComponentProps<typeof TextField> & { currency?: Currency }) {
  const symbol = currencySymbol(currency);
  return (
    <TextField
      inputMode="decimal"
      autoComplete="off"
      placeholder="0.00"
      leading={symbol}
      className={cn(symbol.length > 1 && "pl-13", className)}
      {...props}
    />
  );
}
