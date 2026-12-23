"use client";

import { Moon, Sun } from "lucide-react";
import { useLayoutEffect } from "react";

const systemIsDark = () => matchMedia("(prefers-color-scheme: dark)").matches;

function toggleTheme() {
  const isDark = document.documentElement.classList.toggle("dark");
  try {
    // Choosing what the system already uses clears the override, so the app follows the system again.
    if (isDark === systemIsDark()) localStorage.removeItem("pocket-theme");
    else localStorage.setItem("pocket-theme", isDark ? "dark" : "light");
  } catch {
    // Storage is blocked (private mode, embedded previews). The choice lasts until reload.
  }
}

/** Both labels are rendered and CSS shows the right one, so there is no state to mismatch on load. */
export function ThemeToggle({ className, labelClassName }: { className?: string; labelClassName?: string }) {
  // React clears the class set by the inline script when Strict Mode remounts in development.
  useLayoutEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem("pocket-theme");
    } catch {}
    document.documentElement.classList.toggle("dark", saved ? saved === "dark" : systemIsDark());
  }, []);

  return (
    <button type="button" onClick={toggleTheme} className={className}>
      <Moon aria-hidden="true" className="size-5 lg:size-[1.125rem] dark:hidden" />
      <Sun aria-hidden="true" className="hidden size-5 lg:size-[1.125rem] dark:block" />
      <span className={labelClassName}>
        <span className="dark:hidden">Dark mode</span>
        <span className="hidden dark:inline">Light mode</span>
      </span>
    </button>
  );
}
