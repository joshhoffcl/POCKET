import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { PAGE_SIZE } from "@/lib/supabase/list";
import { cn } from "@/lib/utils";

/** `params` are the filters to keep while moving between pages. */
export function Pagination({
  page,
  total,
  pathname,
  params = {},
}: {
  page: number;
  total: number;
  pathname: string;
  params?: Record<string, string>;
}) {
  const pageCount = Math.ceil(total / PAGE_SIZE);
  if (pageCount <= 1) return null;

  const hrefFor = (target: number) => {
    const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value));
    if (target > 1) query.set("page", String(target));
    return query.size > 0 ? `${pathname}?${query}` : pathname;
  };
  const link = cn(buttonVariants({ variant: "outline" }), "h-11 px-4");

  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground tabular-nums">
        {(page - 1) * PAGE_SIZE + 1} to {Math.min(page * PAGE_SIZE, total)} of {total}
      </p>
      <div className="flex gap-2">
        {page > 1 && (
          <Link href={hrefFor(page - 1)} className={link}>
            <ChevronLeft aria-hidden="true" />
            Previous
          </Link>
        )}
        {page < pageCount && (
          <Link href={hrefFor(page + 1)} className={link}>
            Next
            <ChevronRight aria-hidden="true" />
          </Link>
        )}
      </div>
    </nav>
  );
}
