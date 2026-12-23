import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useId } from "react";
import { cn } from "@/lib/utils";

export function DashboardSection({
  title,
  href,
  action,
  className,
  children,
}: {
  title: string;
  /** Where "View all" goes. Omit when there is no fuller view. */
  href?: string;
  /** Other controls for the heading row. */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("rounded-2xl bg-card p-5 sm:p-6", className)}>
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 id={id} className="text-base font-semibold">
          {title}
        </h2>
        {href && (
          <Link
            href={href}
            className="-my-2 -mr-1 flex items-center gap-0.5 rounded-md py-2 pl-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            View all
            <span className="sr-only">: {title}</span>
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        )}
        {action}
      </div>
      {children}
    </section>
  );
}
