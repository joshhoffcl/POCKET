"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/** Installs the service worker, and says so when a newer version of POCKET is ready. Nothing reloads by itself. */
export function AppUpdates() {
  const [isReady, setIsReady] = useState(false);
  const registration = useRef<ServiceWorkerRegistration>(null);

  useEffect(() => {
    // In development files keep their names, so a stored one would hide changes.
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const { serviceWorker } = navigator;
    // The very first one takes over too, and that is no update.
    let isControlled = serviceWorker.controller !== null;
    const check = () => setIsReady((before) => before || (isControlled && Boolean(registration.current?.waiting)));
    const replaced = () => {
      if (isControlled) setIsReady(true);
      isControlled = true;
    };
    const look = () => {
      if (document.visibilityState === "visible") registration.current?.update().catch(() => {});
    };
    serviceWorker.addEventListener("controllerchange", replaced);
    document.addEventListener("visibilitychange", look);
    serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then((found) => {
        registration.current = found;
        check();
        const follow = () => found.installing?.addEventListener("statechange", check);
        follow();
        found.addEventListener("updatefound", follow);
      })
      // POCKET works the same without it, only not offline.
      .catch(() => {});
    return () => {
      serviceWorker.removeEventListener("controllerchange", replaced);
      document.removeEventListener("visibilitychange", look);
    };
  }, []);

  const update = () => {
    const waiting = registration.current?.waiting;
    if (!waiting) return location.reload();
    navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
    waiting.postMessage("update");
  };

  return (
    <div role="status" className="mb-5 empty:hidden">
      {isReady && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card px-5 py-4 text-sm sm:px-6">
          <p className="min-w-0 font-medium">A new version of POCKET is ready. Finish what you’re typing first.</p>
          <Button className="h-11 px-4" onClick={update}>
            Reload
          </Button>
        </div>
      )}
    </div>
  );
}
