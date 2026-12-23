import Link from "next/link";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { LogoMark } from "@/components/logo";
import { FilledPockets } from "@/features/auth/components/filled-pockets";
import { SetupSteps } from "@/features/auth/components/setup-steps";
import { supabaseConfig } from "@/lib/supabase/config";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="m-3 mr-0 hidden flex-col justify-between rounded-2xl bg-feature p-12 text-feature-foreground lg:flex">
        <p className="max-w-md text-5xl leading-[1.05] font-semibold tracking-tight text-balance">
          Every peso has a purpose.
        </p>
        <FilledPockets className="max-w-xl" />
      </aside>
      <div className="flex flex-col">
        <header className="flex items-center justify-between px-4 pt-3 sm:px-6 lg:px-8 lg:pt-6">
          <span className="inline-flex items-center gap-2">
            <LogoMark className="size-7" />
            <span className="font-semibold tracking-tight">POCKET</span>
          </span>
          <ThemeToggle
            className="-mr-2.5 grid size-11 place-items-center rounded-full text-muted-foreground hover:text-foreground"
            labelClassName="sr-only"
          />
        </header>
        <main className="mx-auto flex w-full flex-1 flex-col px-4 pt-10 pb-16 sm:max-w-sm sm:justify-center sm:px-0 sm:pt-6">
          {supabaseConfig ? children : <SetupSteps />}
        </main>
        <footer className="flex flex-wrap justify-center gap-x-6 px-4 pb-6 text-sm text-muted-foreground">
          <Link href="/privacy" className="rounded-sm py-2 underline-offset-4 hover:underline">
            Privacy policy
          </Link>
          <Link href="/terms" className="rounded-sm py-2 underline-offset-4 hover:underline">
            Terms of use
          </Link>
        </footer>
      </div>
    </div>
  );
}
