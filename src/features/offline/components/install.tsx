"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

/** Chrome's own event. The script in the root layout keeps it, because it can come before React does. */
type InstallEvent = Event & { prompt: () => Promise<{ outcome: string }> };
declare global {
  interface Window {
    pocketInstall?: InstallEvent;
  }
}

function subscribe(listener: () => void) {
  const standalone = matchMedia("(display-mode: standalone)");
  window.addEventListener("pocket-install", listener);
  window.addEventListener("appinstalled", listener);
  standalone.addEventListener("change", listener);
  return () => {
    window.removeEventListener("pocket-install", listener);
    window.removeEventListener("appinstalled", listener);
    standalone.removeEventListener("change", listener);
  };
}

function state(): "installed" | "offered" | "ios" | "menu" {
  if (matchMedia("(display-mode: standalone)").matches) return "installed";
  if (window.pocketInstall) return "offered";
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ? "ios" : "menu";
}

const steps = {
  installed: "You’re using the installed app.",
  offered: null,
  ios: "In Safari, tap Share, then “Add to Home Screen”.",
  menu: "Open your browser’s menu and choose “Install” or “Add to Home screen”.",
};

export function Install() {
  const current = useSyncExternalStore(subscribe, state, () => "menu" as const);
  const install = async () => {
    await window.pocketInstall?.prompt();
    // The browser gives a new event if it can be offered again.
    window.pocketInstall = undefined;
    window.dispatchEvent(new Event("pocket-install"));
  };
  return (
    <div className="space-y-4 text-sm">
      <p className="text-muted-foreground">
        Put POCKET on your home screen, in a window of its own. Offline you can still write down transactions, which are
        saved once you’re back. Your other records are never kept on the device.
      </p>
      {steps[current] ? (
        <p className="font-medium">{steps[current]}</p>
      ) : (
        <Button variant="outline" className="h-11 w-full px-5 sm:w-auto" onClick={install}>
          Install POCKET
        </Button>
      )}
    </div>
  );
}
