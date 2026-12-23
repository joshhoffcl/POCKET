"use client";

import type { ReactNode } from "react";
import { FieldNotes, useField } from "./field";

/** One box to tick, with its own error. Use inside `ActionForm`. */
export function CheckField({ name, children }: { name: string; children: ReactNode }) {
  const { id, error, lastValue, control } = useField(name);
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3 text-sm">
        <input
          {...control}
          type="checkbox"
          defaultChecked={lastValue === "on"}
          className="mt-0.5 size-5 shrink-0 cursor-pointer accent-primary"
        />
        <span className="min-w-0">{children}</span>
      </label>
      <FieldNotes id={id} error={error} />
    </div>
  );
}
