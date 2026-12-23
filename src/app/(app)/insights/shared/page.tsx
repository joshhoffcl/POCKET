import { SearchX, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { SelectField } from "@/components/form/select-field";
import { buttonVariants } from "@/components/ui/button";
import { InsightsSkeleton } from "@/features/insights/components/insights-skeleton";
import { PeriodFilter } from "@/features/insights/components/period-filter";
import { SharedInsights } from "@/features/insights/components/shared-insights";
import { getSharedInsights, getSpaceChoices, readPeriod } from "@/features/insights/data";
import { getPeople } from "@/features/spaces/data";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Shared insights" };

export default function SharedInsightsPage({ searchParams }: PageProps<"/insights/shared">) {
  return (
    <Suspense fallback={<InsightsSkeleton />}>
      <ChosenSpace searchParams={searchParams} />
    </Suspense>
  );
}

async function ChosenSpace({ searchParams }: Pick<PageProps<"/insights/shared">, "searchParams">) {
  const [{ filters, period }, spaces, params] = await Promise.all([
    readPeriod(searchParams),
    getSpaceChoices(),
    searchParams,
  ]);
  if (spaces.length === 0) {
    return (
      <div className="rounded-2xl bg-card">
        <EmptyState
          icon={Users}
          title="You’re not in a shared space yet"
          description="Start one with your family, partner or friends, and its insights show up here."
        >
          <Link href="/spaces" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
            Go to Shared Spaces
          </Link>
        </EmptyState>
      </div>
    );
  }
  // Only ever one of the user's own spaces. The database checks it again.
  const space = params.space ? spaces.find(({ id }) => id === params.space) : spaces[0];
  const [data, people] = space
    ? await Promise.all([getSharedInsights(space.id, period), getPeople(space.id)])
    : [null, null];
  return (
    <>
      <PeriodFilter filters={filters} period={period}>
        <SelectField
          name="space"
          label="Space"
          hideLabel
          defaultValue={space?.id ?? ""}
          options={[
            ...(space ? [] : [{ value: "", label: "Choose a space" }]),
            ...spaces.map(({ id, name, archived_at }) => ({
              value: id,
              label: archived_at ? `${name} (archived)` : name,
            })),
          ]}
        />
      </PeriodFilter>
      {space && data && people ? (
        <SharedInsights space={space} data={data} people={people} />
      ) : (
        <div className="rounded-2xl bg-card">
          <EmptyState
            icon={SearchX}
            title="This space isn’t available"
            description="It doesn’t exist, or you’re not a member of it. Choose one of your spaces above."
          />
        </div>
      )}
    </>
  );
}
