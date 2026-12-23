"use client";

import type { ComponentProps, ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Field, type FieldProps, useField } from "./field";

type TextFieldProps = FieldProps &
  Omit<ComponentProps<"input">, "id" | "name"> & {
    /** Sits inside the left edge of the input. */
    leading?: ReactNode;
    /** Sits inside the right edge of the input. */
    trailing?: ReactNode;
  };

/** Labelled input that shows its own error. Use inside `ActionForm`. */
export function TextField({
  name,
  label,
  hint,
  hideLabel,
  optional,
  leading,
  trailing,
  defaultValue,
  className,
  ...props
}: TextFieldProps) {
  const { id, error, lastValue, control } = useField(name, hint);
  return (
    <Field id={id} label={label} hint={hint} error={error} hideLabel={hideLabel} optional={optional}>
      <div className="relative">
        {leading && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-muted-foreground"
          >
            {leading}
          </span>
        )}
        <Input
          {...control}
          defaultValue={lastValue ?? defaultValue}
          className={cn("h-11 bg-card px-3 dark:bg-card", leading && "pl-9", trailing && "pr-12", className)}
          {...props}
        />
        {trailing}
      </div>
    </Field>
  );
}
