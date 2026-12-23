import { Skeleton } from "@/components/ui/skeleton";

export function InsightsSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-5">
      <Skeleton className="h-11 rounded-lg sm:w-48" />
      <Skeleton className="h-52 rounded-2xl" />
      <Skeleton className="h-96 rounded-2xl" />
    </div>
  );
}
