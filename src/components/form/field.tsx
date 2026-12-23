"use client";

import { CircleAlert } from "lucide-react";
import { type ReactNode, use, useId } from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { FormStateContext } from "./action-form";

export type FieldProps = {
  name: string;
  label: string;
  hint?: string;
  /** For filters, where the control explains itself on screen. */
  hideLabel?: boolean;
  /** Says so in the label. Fields are required unless marked. */
  optional?: boolean;
};

/** Finds a field's error and last value by name, and links the two to its control. */
export function useField(name: string, hint?: string) {
  const id = useId();
  const { errors, values } = use(FormStateContext);
  const error = errors?.[name]?.[0];
  return {
    id,
    error,
    lastValue: values?.[name],
    control: {
      id,
      name,
      "aria-invalid": error ? (true as const) : undefined,
      "aria-describedby":
        [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined,
    },
  };
}

/** Label, control, error, hint. */
export function Field({
  id,
  label,
  hint,
  error,
  hideLabel,
  optional,
  children,
}: Omit<FieldProps, "name"> & { id: string; error?: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={id} className={cn(hideLabel && "sr-only")}>
        {label}
        {optional && <span className="-ml-1 font-normal text-muted-foreground">(optional)</span>}
      </Label>
      {children}
      <FieldNotes id={id} hint={hint} error={error} />
    </div>
  );
}

export function FieldNotes({ id, hint, error }: { id: string; hint?: string; error?: string }) {
  return (
    <>
      {error && (
        <p id={`${id}-error`} className="flex gap-1.5 text-sm font-medium">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
    </>
  );
}
