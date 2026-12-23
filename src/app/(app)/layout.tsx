import { Bell } from "lucide-react";
import { type ReactNode, Suspense } from "react";
import Link from "next/link";
import { MobileNav } from "@/components/layout/mobile-nav";
import { NavLink } from "@/components/layout/nav-link";
import { Sidebar } from "@/components/layout/sidebar";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { LogoMark } from "@/components/logo";
import { Toaster } from "@/components/ui/toaster";
import { LiveUpdates } from "@/features/notifications/components/live-updates";
import { AppUpdates } from "@/features/offline/components/app-updates";
import { OfflineSupport } from "@/features/offline/components/offline-support";
import { UnreadCount } from "@/features/notifications/components/unread-count";

/** Shell for every signed-in screen. `src/proxy.ts` turns away visitors without a session. */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[5.5rem_minmax(0,1fr)] lg:grid-cols-[15rem_minmax(0,1fr)]">
      <a
        href="#content"
        className="sr-only z-50 rounded-lg bg-primary text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <Sidebar />
      <div>
        <header className="flex items-center justify-between px-4 pt-3 sm:px-6 md:hidden">
          <Link href="/dashboard" className="inline-flex items-center gap-2 rounded-lg">
            <LogoMark className="size-7" />
            <span className="font-semibold tracking-tight">POCKET</span>
          </Link>
          <div className="-mr-2.5 flex">
            <NavLink
              href="/notifications"
              className="relative grid size-11 place-items-center rounded-full text-muted-foreground aria-[current=page]:text-primary"
            >
              <Bell aria-hidden="true" className="size-5" />
              <span className="sr-only">Notifications</span>
              <Suspense>
                <UnreadCount className="absolute top-0.5 left-5.5 ring-2 ring-background" />
              </Suspense>
            </NavLink>
            <ThemeToggle
              className="grid size-11 place-items-center rounded-full text-muted-foreground"
              labelClassName="sr-only"
            />
          </div>
        </header>
        <main
          id="content"
          tabIndex={-1}
          className="mx-auto max-w-7xl px-4 pt-5 pb-24 outline-none sm:px-6 md:py-8 lg:px-8"
        >
          <AppUpdates />
          <Suspense>
            <OfflineSupport />
          </Suspense>
          {children}
        </main>
      </div>
      <MobileNav />
      <Toaster />
      <LiveUpdates />
    </div>
  );
}
