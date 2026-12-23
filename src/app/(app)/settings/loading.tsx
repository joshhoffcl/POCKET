import { Skeleton } from "@/components/ui/skeleton";

export default function SettingsLoading() {
  return (
    <div role="status" className="max-w-2xl space-y-5">
      <span className="sr-only">Loading settings</span>
      <Skeleton className="h-12 w-40" />
      <Skeleton className="h-96 rounded-2xl" />
      <Skeleton className="h-44 rounded-2xl" />
    </div>
  );
}
