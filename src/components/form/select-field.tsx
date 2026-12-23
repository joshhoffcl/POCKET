"use client";

import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { Field, type FieldProps, useField } from "./field";

export type Option = { value: string; label: string };

/** The platform's own select, so phones show their native picker. */
export function SelectField({
  options,
  hint,
  hideLabel,
  label,
  optional,
  name,
  ...props
}: FieldProps & { options: Option[] } & Omit<ComponentProps<"select">, "id" | "name" | "children">) {
  const { id, error, control } = useField(name, hint);
  return (
    <Field id={id} label={label} hint={hint} error={error} hideLabel={hideLabel} optional={optional}>
      <div className="relative">
        <select
          {...control}
          className="h-11 w-full cursor-pointer appearance-none truncate rounded-lg border border-input bg-card pr-9 pl-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-foreground aria-invalid:ring-1 aria-invalid:ring-foreground md:text-sm"
          {...props}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
      </div>
    </Field>
  );
}
