import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** The same for a record that never existed and one that belongs to someone else, so links can't be used to probe. */
export default function RecordNotFound() {
  return (
    <div className="space-y-5">
      <PageHeader title="Not found" description="The link may be wrong, or this was deleted." />
      <Link href="/dashboard" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-5")}>
        Go to dashboard
      </Link>
    </div>
  );
}
