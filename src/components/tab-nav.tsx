"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** Tabs that are pages. On phones they scroll sideways, with the current one in view. The first is the parent page. */
export function TabNav({
  label,
  base,
  tabs,
  query = "",
}: {
  label: string;
  base: string;
  /** Path below `base`, and the name to show. */
  tabs: [path: string, label: string][];
  /** Kept when changing tabs, such as "?period=this-year". */
  query?: string;
}) {
  const pathname = usePathname();
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const list = listRef.current;
    const current = list?.querySelector<HTMLElement>("[aria-current=page]");
    if (list && current) list.scrollLeft = current.offsetLeft - (list.clientWidth - current.offsetWidth) / 2;
  }, [pathname]);

  return (
    <nav aria-label={label} className="-mx-4 sm:mx-0">
      <ul ref={listRef} className="relative flex [scrollbar-width:none] gap-1 overflow-x-auto px-4 py-1 sm:px-1">
        {tabs.map(([path, name]) => {
          const href = base + path;
          const isCurrent = path === "" ? pathname === base : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={path}>
              <Link
                href={href + query}
                aria-current={isCurrent ? "page" : undefined}
                className="flex h-11 items-center rounded-lg px-3.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:bg-card aria-[current=page]:text-foreground"
              >
                {name}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
