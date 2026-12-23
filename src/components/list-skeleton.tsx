import { Skeleton } from "@/components/ui/skeleton";

/** Stands in for a filter row and a list while they load. */
export function ListSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-5">
      <Skeleton className="h-11 rounded-lg" />
      <Skeleton className="h-80 rounded-2xl" />
    </div>
  );
}
