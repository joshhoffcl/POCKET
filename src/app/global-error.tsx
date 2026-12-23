"use client";

import { useEffect } from "react";

/** Stands in for the root layout when that fails, so it relies on none of the app's styles or components. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en-PH" style={{ colorScheme: "light dark" }}>
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif" }}>
        <title>Something went wrong · POCKET</title>
        <main
          role="alert"
          style={{ display: "grid", minHeight: "100dvh", placeContent: "center", justifyItems: "center", padding: 16, textAlign: "center" }}
        >
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>POCKET didn’t load</h1>
          <p style={{ maxWidth: "24rem", margin: "8px 0 24px" }}>
            Something went wrong on our side. What you saved is safe. Try again in a minute.
          </p>
          <button type="button" onClick={() => retry()} style={{ minHeight: 44, padding: "0 20px", font: "inherit" }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
