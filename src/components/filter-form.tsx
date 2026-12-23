"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useRef, useTransition } from "react";
import { cn } from "@/lib/utils";

/**
 * Filters live in the URL, so a view can be bookmarked and Back works. Changing any field applies it at
 * once, and typing applies after a short pause. A new filter starts again from page 1.
 */
export function FilterForm({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function apply() {
    clearTimeout(timer.current);
    timer.current = undefined;
    if (!formRef.current) return;
    const params = new URLSearchParams();
    for (const [name, value] of new FormData(formRef.current)) {
      if (typeof value === "string" && value.trim()) params.set(name, value.trim());
    }
    startTransition(() => router.replace(params.size > 0 ? `${pathname}?${params}` : pathname, { scroll: false }));
  }

  // The fields keep their own state, so Back and "Clear filters" have to be copied into them.
  useEffect(() => {
    if (timer.current) return;
    for (const field of formRef.current?.elements ?? []) {
      if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement)) continue;
      const value = searchParams.get(field.name);
      if (field instanceof HTMLInputElement && field.type === "radio") {
        field.checked = value === null ? field.defaultChecked : field.value === value;
      } else if (field.value.trim() !== (value ?? "")) {
        field.value = value ?? (field instanceof HTMLSelectElement ? field.options[0].value : "");
      }
    }
  }, [searchParams]);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <form
      ref={formRef}
      role="search"
      aria-label={label}
      aria-busy={isPending}
      className={cn("transition-opacity aria-busy:opacity-60", className)}
      onSubmit={(event) => {
        event.preventDefault();
        apply();
      }}
      onChange={(event) => {
        clearTimeout(timer.current);
        const isTyping = event.target instanceof HTMLInputElement && ["search", "date"].includes(event.target.type);
        timer.current = setTimeout(apply, isTyping ? 350 : 0);
      }}
    >
      {children}
    </form>
  );
}
