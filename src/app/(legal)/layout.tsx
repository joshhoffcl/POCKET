import Link from "next/link";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { LogoMark } from "@/components/logo";
import { textLink } from "@/features/auth/components/text-link";

/** Open to everyone, signed in or not. */
export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
      <header className="flex items-center justify-between pt-3 lg:pt-6">
        <Link href="/dashboard" className="inline-flex min-h-11 items-center gap-2 rounded-lg">
          <LogoMark className="size-7" />
          <span className="font-semibold tracking-tight">POCKET</span>
        </Link>
        <ThemeToggle
          className="-mr-2.5 grid size-11 place-items-center rounded-full text-muted-foreground hover:text-foreground"
          labelClassName="sr-only"
        />
      </header>
      <main className="pt-8">{children}</main>
      <footer className="mt-12 flex flex-wrap gap-x-6 gap-y-2 border-t pt-6 text-sm">
        <Link href="/privacy" className={textLink}>
          Privacy policy
        </Link>
        <Link href="/terms" className={textLink}>
          Terms of use
        </Link>
      </footer>
    </div>
  );
}
