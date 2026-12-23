"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="max-w-xl rounded-2xl bg-card p-6">
      <h1 className="text-xl font-semibold tracking-tight">This page didn’t load</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Something went wrong while loading it. Check your connection, then try again. If it keeps happening, reload the app.
      </p>
      <Button size="lg" className="mt-6 px-4" onClick={() => retry()}>
        Try again
      </Button>
    </div>
  );
}
