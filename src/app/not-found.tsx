import type { Metadata } from "next";
import Link from "next/link";
import { PocketLogo } from "@/components/brand/pocket-logo";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-content-center justify-items-center px-4 text-center">
      <PocketLogo variant="mark" size="large" alt="" />
      <h1 className="mt-6 text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        This address doesn’t match anything in POCKET. Check the link, or start from your dashboard.
      </p>
      <Link href="/dashboard" className={cn(buttonVariants({ size: "lg" }), "mt-6 px-4")}>
        Go to dashboard
      </Link>
    </main>
  );
}
