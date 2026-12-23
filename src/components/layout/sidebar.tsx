import { Bell } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { LogoMark } from "@/components/logo";
import { type NavItem, personalNav, settingsNav, sharedNav } from "@/config/navigation";
import { UnreadCount } from "@/features/notifications/components/unread-count";
import { cn } from "@/lib/utils";
import { NavLink } from "./nav-link";
import { ThemeToggle } from "./theme-toggle";

const itemStyles =
  "flex w-full flex-col items-center gap-1 rounded-lg px-1 py-2 text-[0.6875rem] font-medium text-muted-foreground transition-colors hover:bg-card/70 hover:text-foreground aria-[current=page]:bg-card aria-[current=page]:text-primary lg:flex-row lg:gap-3 lg:px-3 lg:text-sm";

/** Icon-and-label rail on tablets, full sidebar from `lg` up. Hidden on phones. */
export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto bg-sidebar px-2 py-5 md:flex lg:px-4">
      <Link
        href="/dashboard"
        className="mb-6 flex items-center justify-center gap-2.5 rounded-lg lg:justify-start lg:px-2"
      >
        <LogoMark />
        <span className="sr-only text-lg font-semibold tracking-tight lg:not-sr-only">POCKET</span>
      </Link>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-4 lg:gap-6">
        <NavGroup label="Personal" items={personalNav} />
        <NavGroup label="Shared" items={sharedNav} />
        <ul className="mt-auto space-y-0.5">
          <li>
            <NavLink href="/notifications" className={cn(itemStyles, "relative")}>
              <Bell aria-hidden="true" className="size-5 lg:size-[1.125rem]" />
              <span className="lg:hidden">Alerts</span>
              <span className="hidden lg:inline">Notifications</span>
              <Suspense>
                <UnreadCount className="absolute top-0.5 left-1/2 ml-1 ring-2 ring-sidebar lg:static lg:ml-auto lg:ring-0" />
              </Suspense>
            </NavLink>
          </li>
          <li>
            <ThemeToggle className={itemStyles} />
          </li>
          <SidebarItem item={settingsNav} />
        </ul>
      </nav>
    </aside>
  );
}

function NavGroup({ label, items }: { label: string; items: NavItem[] }) {
  const id = `nav-${label.toLowerCase()}`;
  return (
    <div>
      <p id={id} className="sr-only text-xs font-medium text-muted-foreground lg:not-sr-only lg:mb-2 lg:px-3">
        {label}
      </p>
      <ul aria-labelledby={id} className="space-y-0.5">
        {items.map((item) => (
          <SidebarItem key={item.href} item={item} />
        ))}
      </ul>
    </div>
  );
}

function SidebarItem({ item }: { item: NavItem }) {
  return (
    <li>
      <NavLink
        href={item.href}
        className={itemStyles}
      >
        <item.icon aria-hidden="true" className="size-5 lg:size-[1.125rem]" />
        <span className="lg:hidden">{item.shortLabel}</span>
        <span className="hidden lg:inline">{item.label}</span>
      </NavLink>
    </li>
  );
}
