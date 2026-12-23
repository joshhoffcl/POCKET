"use client";

import { Ellipsis } from "lucide-react";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { mobileMore, mobileTabs } from "@/config/navigation";
import { NavLink } from "./nav-link";

const tabStyles =
  "flex min-h-14 w-full flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium text-muted-foreground transition-colors aria-[current=page]:font-semibold aria-[current=page]:text-primary has-data-current:font-semibold has-data-current:text-primary aria-[current=page]:[&_svg]:stroke-[2.5] has-data-current:[&_svg]:stroke-[2.5]";

/** Bottom tab bar for phones. Destinations that don't fit open in a sheet. */
export function MobileNav() {
  const [open, setOpen] = useState(false);

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="flex px-1">
        {mobileTabs.map((item) => (
          <li key={item.href} className="flex-auto">
            <NavLink href={item.href} className={tabStyles}>
              <item.icon aria-hidden="true" className="size-5" />
              {item.shortLabel}
            </NavLink>
          </li>
        ))}
        <li className="flex-auto">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger className={tabStyles}>
              <Ellipsis aria-hidden="true" className="size-5" />
              More
              <Suspense>
                <InMoreMarker />
              </Suspense>
            </SheetTrigger>
            <SheetContent side="bottom" className="rounded-t-2xl pb-[env(safe-area-inset-bottom)]">
              <SheetHeader>
                <SheetTitle>More</SheetTitle>
              </SheetHeader>
              <ul className="px-2 pb-4">
                {mobileMore.map((item) => (
                  <li key={item.href}>
                    <NavLink
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className="flex min-h-12 items-center gap-3 rounded-lg px-3 text-base font-medium aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
                    >
                      <item.icon aria-hidden="true" className="size-5 text-muted-foreground" />
                      {item.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </SheetContent>
          </Sheet>
        </li>
      </ul>
    </nav>
  );
}

/** Marks the More tab as current when the page is one of the destinations inside it. */
function InMoreMarker() {
  const pathname = usePathname();
  return mobileMore.some((item) => pathname.startsWith(item.href)) ? <span data-current hidden /> : null;
}
