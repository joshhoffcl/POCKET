import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { InsightsSkeleton } from "@/features/insights/components/insights-skeleton";
import { PeriodFilter } from "@/features/insights/components/period-filter";
import { SharedInsights } from "@/features/insights/components/shared-insights";
import { getSharedInsights, readPeriod } from "@/features/insights/data";
import { getPeople, requireSpace } from "@/features/spaces/data";

export const metadata: Metadata = { title: "Space insights" };

export default function SpaceInsightsPage(props: PageProps<"/spaces/[id]/insights">) {
  return (
    <Suspense fallback={<InsightsSkeleton />}>
      <SpaceInsights {...props} />
    </Suspense>
  );
}

async function SpaceInsights({ params, searchParams }: PageProps<"/spaces/[id]/insights">) {
  const [space, { filters, period }] = await Promise.all([requireSpace(params), readPeriod(searchParams)]);
  const [data, people] = await Promise.all([getSharedInsights(space.id, period), getPeople(space.id)]);
  if (!data) notFound();
  return (
    <>
      <h2 className="text-lg font-semibold">Insights</h2>
      <PeriodFilter filters={filters} period={period} />
      <SharedInsights space={space} data={data} people={people} />
    </>
  );
}
