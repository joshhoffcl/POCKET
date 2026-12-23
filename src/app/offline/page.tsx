import type { Metadata } from "next";
import { PocketLogo } from "@/components/brand/pocket-logo";
import { Toaster } from "@/components/ui/toaster";
import { OfflineScreen } from "@/features/offline/components/offline-screen";

export const metadata: Metadata = { title: "Offline", robots: { index: false } };

/** Stored on the device by the service worker, so nothing here may depend on who asks for it. */
export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center px-4 pt-[18dvh] pb-10 text-center">
      <PocketLogo variant="mark" size="large" alt="" />
      <h1 className="mt-6 text-2xl font-semibold tracking-tight">POCKET can’t be reached</h1>
      <OfflineScreen />
      <Toaster />
    </main>
  );
}
