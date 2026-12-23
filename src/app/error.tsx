"use client";

import { useEffect } from "react";
import { PocketLogo } from "@/components/brand/pocket-logo";
import { Button } from "@/components/ui/button";

/** For the screens outside the signed-in app, which has its own. */
export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main role="alert" className="grid min-h-dvh place-content-center justify-items-center px-4 text-center">
      <PocketLogo variant="mark" size="large" alt="" />
      <h1 className="mt-6 text-2xl font-semibold tracking-tight">This page didn’t load</h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        Something went wrong while loading it. Check your connection, then try again.
      </p>
      <Button size="lg" className="mt-6 px-4" onClick={() => retry()}>
        Try again
      </Button>
    </main>
  );
}
