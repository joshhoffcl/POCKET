import { ChevronRight } from "lucide-react";
import { type Currency, formatMoney } from "@/lib/money";
import type { ChartRow, Series } from "./chart-plot";

const swatches = ["bg-chart-1", "bg-chart-2"];

export function Legend({ series }: { series: Series[] }) {
  return (
    <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem] text-muted-foreground">
      {series.map(({ key, label }, index) => (
        <li key={key} className="flex items-center gap-2">
          <span aria-hidden="true" className={`size-2.5 rounded-sm ${swatches[index]}`} />
          {label}
        </li>
      ))}
    </ul>
  );
}

/** The same figures in words, for screen readers and for anyone who wants the exact amounts. */
export function ChartTable({
  label,
  heading,
  rows,
  series,
  currency,
}: {
  label: string;
  /** What the first column holds, such as "Month". */
  heading: string;
  rows: ChartRow[];
  series: Series[];
  currency: Currency;
}) {
  return (
    <details className="group mt-3">
      <summary className="-ml-1 inline-flex min-h-9 cursor-pointer list-none items-center gap-1 rounded-md pr-2 text-[0.8125rem] font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden="true" className="size-4 transition-transform group-open:rotate-90" />
        Show as a table
      </summary>
      <div tabIndex={0} role="group" aria-label={`${label}, table`} className="mt-2 max-h-80 overflow-auto rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <table className="w-full text-[0.8125rem]">
          <caption className="sr-only">{label}</caption>
          <thead className="sticky top-0 bg-card text-muted-foreground">
            <tr className="border-b">
              <th scope="col" className="py-2 pr-4 text-left font-medium">
                {heading}
              </th>
              {series.map(({ key, label: name }) => (
                <th key={key} scope="col" className="py-2 pl-4 text-right font-medium">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row) => (
              <tr key={row.name}>
                <th scope="row" className="py-2 pr-4 text-left font-normal whitespace-nowrap">
                  {row.name}
                </th>
                {series.map(({ key }) => (
                  <td key={key} className="py-2 pl-4 text-right whitespace-nowrap tabular-nums">
                    {formatMoney(row.amounts[key], currency)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
