import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardSection } from "@/components/dashboard-section";
import { ListSkeleton } from "@/components/list-skeleton";
import { Pagination } from "@/components/pagination";
import { ActivityList } from "@/features/spaces/components/activity-list";
import { getActivity, getPeople, requireSpace } from "@/features/spaces/data";
import { activityFilterSchema } from "@/features/spaces/schemas";

export const metadata: Metadata = { title: "Space activity" };

export default function SpaceActivityPage(props: PageProps<"/spaces/[id]/activity">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Activity {...props} />
    </Suspense>
  );
}

async function Activity({ params, searchParams }: PageProps<"/spaces/[id]/activity">) {
  const space = await requireSpace(params);
  const { page } = activityFilterSchema.parse(await searchParams);
  const [{ activity, total }, people] = await Promise.all([getActivity(space.id, page), getPeople(space.id)]);
  return (
    <>
      <DashboardSection title="Activity">
        {activity.length > 0 ? (
          <ActivityList activity={activity} people={people} currency={space.currency} />
        ) : (
          <p className="text-sm text-muted-foreground">There is nothing on this page.</p>
        )}
      </DashboardSection>
      <Pagination page={page} total={total} pathname={`/spaces/${space.id}/activity`} />
    </>
  );
}
