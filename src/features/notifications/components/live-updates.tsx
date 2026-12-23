"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Reloads the open page's data when something happens in one of the user's spaces, or a notification arrives.
 * The user's private channel only says that something changed. The page then loads the new figures from the
 * server as always, so nothing on screen is worked out from the message.
 */
export function LiveUpdates() {
  const router = useRouter();
  useEffect(() => {
    let leave = () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    let hasConnected = false;
    let isClosed = false;
    // One action can log several lines. Wait for the last one.
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 300);
    };
    const listen = async () => {
      // Loaded after the page, which shows everything without it.
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { data } = await supabase.auth.getClaims();
      // A channel that joins before the session has loaded joins as a stranger, and is refused.
      await supabase.realtime.setAuth();
      if (!data || isClosed) return;
      const channel = supabase
        .channel(`user:${data.claims.sub}`, { config: { private: true } })
        .on("broadcast", { event: "changed" }, refresh)
        .subscribe((status) => {
          if (status !== "SUBSCRIBED") return;
          // Back after a lost connection: catch up on what was missed.
          if (hasConnected) refresh();
          hasConnected = true;
        });
      leave = () => void supabase.removeChannel(channel);
    };
    // Without a connection the page simply doesn't update by itself.
    listen().catch(() => {});
    return () => {
      isClosed = true;
      clearTimeout(timer);
      leave();
    };
  }, [router]);
  return null;
}
