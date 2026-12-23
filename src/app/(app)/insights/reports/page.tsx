import { Download, FileText } from "lucide-react";
import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { InsightsSkeleton } from "@/features/insights/components/insights-skeleton";
import { ReportFilter } from "@/features/insights/components/report-filter";
import { ReportPreview } from "@/features/insights/components/report-preview";
import { getGoalChoices, getSpaceChoices } from "@/features/insights/data";
import { buildReport } from "@/features/insights/reports/build";
import { exportHref, isComplete, reportFilterSchema, reportPeriod } from "@/features/insights/reports/schemas";
import { getCategories } from "@/features/transactions/data";
import { formatDateRange } from "@/lib/dates";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Financial reports" };

const PREVIEW_ROWS = 8;

export default function ReportsPage({ searchParams }: PageProps<"/insights/reports">) {
  return (
    <Suspense fallback={<InsightsSkeleton />}>
      <Reports searchParams={searchParams} />
    </Suspense>
  );
}

async function Reports({ searchParams }: Pick<PageProps<"/insights/reports">, "searchParams">) {
  const params = await searchParams;
  await io();
  const filters = reportFilterSchema.safeParse(params).data ?? reportFilterSchema.parse({});
  const [report, categories, goals, spaces] = await Promise.all([
    buildReport(filters, PREVIEW_ROWS),
    getCategories(),
    getGoalChoices(),
    getSpaceChoices(),
  ]);
  const needsSpace = filters.type === "shared" && !filters.space;
  return (
    <>
      <ReportFilter filters={filters} categories={categories} goals={goals} spaces={spaces} />
      {report ? (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold">{report.title}</h2>
              <p className="text-sm wrap-anywhere text-muted-foreground">
                {report.subject}, {formatDateRange(report.period.from, report.period.to)}
                {!isComplete(filters.type, reportPeriod(filters)) && " (so far)"}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a href={exportHref(filters, "pdf")} download className={cn(buttonVariants(), "h-11 px-4")}>
                <Download aria-hidden="true" />
                Download PDF
              </a>
              <a
                href={exportHref(filters, "csv")}
                download
                className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}
              >
                <Download aria-hidden="true" />
                Download CSV
              </a>
            </div>
          </div>
          <ReportPreview report={report} />
        </>
      ) : (
        <div className="rounded-2xl bg-card">
          <EmptyState
            icon={FileText}
            title={
              needsSpace
                ? spaces.length > 0
                  ? "Choose a shared space"
                  : "You’re not in a shared space yet"
                : "This report isn’t available"
            }
            description={
              needsSpace
                ? "The report covers one space at a time, and only spaces you’re a member of."
                : "The category, goal or space doesn’t exist, or it isn’t yours. Choose another one above."
            }
          />
        </div>
      )}
    </>
  );
}
