import type { NextRequest } from "next/server";
import { requireUser } from "@/features/auth/session";
import { buildReport } from "@/features/insights/reports/build";
import { reportToCsv } from "@/features/insights/reports/csv";
import { reportToPdf } from "@/features/insights/reports/pdf";
import { exportSchema } from "@/features/insights/reports/schemas";

/** Hundreds of rows on paper help nobody. The CSV has every one. */
const PDF_ROWS = 300;

const headers = {
  // One person's records. No shared cache may keep them, and neither may the browser.
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

/** Makes the file on request, for whoever is signed in. Nothing is stored, so there is no link to leak. */
export async function GET(request: NextRequest) {
  await requireUser();
  const parsed = exportSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) {
    return new Response("This report can’t be made. Go back and choose the filters again.", { status: 400, headers });
  }
  const { format, ...filters } = parsed.data;
  const report = await buildReport(filters, format === "csv" ? Infinity : PDF_ROWS);
  if (!report) {
    return new Response("There is no such report, or it isn’t yours to see.", { status: 404, headers });
  }
  const name = `pocket-${filters.type}-${report.period.from}-to-${report.period.to}.${format}`;
  return new Response(format === "csv" ? reportToCsv(report) : await reportToPdf(report), {
    headers: {
      ...headers,
      "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "application/pdf",
      "Content-Disposition": `attachment; filename="${name}"`,
    },
  });
}
