import { DashboardSection } from "@/components/dashboard-section";
import { cn } from "@/lib/utils";
import { formatCell, type Kind, type Report, type Section } from "../reports/model";

/** The report as it will be downloaded, with long lists cut short. */
export function ReportPreview({ report }: { report: Report }) {
  return (
    <>
      <section aria-label="Summary" className="rounded-2xl bg-card p-5 sm:p-6">
        <dl className="grid grid-cols-1 gap-x-6 gap-y-5 min-[22rem]:grid-cols-2 lg:grid-cols-4">
          {report.metrics.map(({ label, value, kind }) => (
            <div key={label} className="min-w-0">
              <dt className="text-[0.8125rem] text-muted-foreground">{label}</dt>
              <dd className="mt-0.5 text-lg font-semibold tracking-tight tabular-nums wrap-anywhere">
                {formatCell(value, kind, report.currency)}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      {report.sections.map((section) => (
        <DashboardSection key={section.title} title={section.title}>
          <ReportTable section={section} currency={report.currency} />
        </DashboardSection>
      ))}
      <DashboardSection title="What the figures mean">
        <dl className="space-y-3 text-[0.8125rem]">
          {report.metrics.map(({ label, definition }) => (
            <div key={label}>
              <dt className="font-medium">{label}</dt>
              <dd className="max-w-prose text-muted-foreground">{definition}</dd>
            </div>
          ))}
        </dl>
      </DashboardSection>
    </>
  );
}

function ReportTable({ section, currency }: { section: Section; currency: Report["currency"] }) {
  const { title, note, columns, rows, rowCount = rows.length } = section;
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">Nothing to show.</p>;
  return (
    <>
      {note && <p className="-mt-3 mb-3 text-[0.8125rem] text-muted-foreground">{note}</p>}
      <div
        tabIndex={0}
        role="group"
        aria-label={`${title}, table`}
        className="overflow-x-auto rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <table className="w-full text-[0.8125rem]">
          <caption className="sr-only">{title}</caption>
          <thead className="text-muted-foreground">
            <tr className="border-b">
              {columns.map(({ label, kind }) => (
                <th key={label} scope="col" className={cn(cellClass(kind), "font-medium whitespace-nowrap")}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row, place) => (
              <tr key={place}>
                {row.map((value, index) => (
                  <td key={columns[index].label} className={cellClass(columns[index].kind)}>
                    {formatCell(value, columns[index].kind, currency)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rowCount > rows.length && (
        <p className="mt-3 text-[0.8125rem] text-muted-foreground">
          The latest {rows.length} of {rowCount.toLocaleString("en-PH")}. The downloads have more.
        </p>
      )}
    </>
  );
}

const cellClass = (kind: Kind) =>
  cn(
    "py-2 pr-4 last:pr-0",
    kind === "text" ? "min-w-28 text-left wrap-anywhere" : "whitespace-nowrap tabular-nums",
    kind === "date" && "text-left",
    kind !== "text" && kind !== "date" && "text-right",
  );
