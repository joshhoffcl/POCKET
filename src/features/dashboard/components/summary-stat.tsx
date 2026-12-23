import { describeChange, formatPeso } from "@/lib/money";

/** A headline amount with its change from an earlier period. Render inside a `<dl>`. */
export function SummaryStat({
  label,
  amount,
  previousAmount,
}: {
  label: string;
  /** Integer centavos. */
  amount: number;
  /** Integer centavos. */
  previousAmount: number;
}) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 text-right sm:max-xl:grid-cols-1 sm:max-xl:text-left">
      <dt className="text-left text-sm text-muted-foreground">{label}</dt>
      <dd className="text-xl font-semibold tracking-tight">{formatPeso(amount)}</dd>
      <dd className="col-span-full text-[0.8125rem] text-muted-foreground">
        {describeChange(amount, previousAmount)}
      </dd>
    </div>
  );
}
