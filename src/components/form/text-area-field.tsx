"use client";

import type { ComponentProps } from "react";
import { Field, type FieldProps, useField } from "./field";

export function TextAreaField({
  label,
  hint,
  hideLabel,
  optional,
  name,
  ...props
}: FieldProps & Omit<ComponentProps<"textarea">, "id" | "name">) {
  const { id, error, control } = useField(name, hint);
  return (
    <Field id={id} label={label} hint={hint} error={error} hideLabel={hideLabel} optional={optional}>
      <textarea
        {...control}
        rows={2}
        className="field-sizing-content max-h-40 min-h-17 w-full rounded-lg border border-input bg-card px-3 py-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-foreground aria-invalid:ring-1 aria-invalid:ring-foreground md:text-sm"
        {...props}
      />
    </Field>
  );
}
