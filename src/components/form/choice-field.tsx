"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { FieldNotes, type FieldProps, useField } from "./field";

type Choice = {
  value: string;
  label: string;
  /** Shown instead of the label, which stays for screen readers. */
  visual?: ReactNode;
};

const shapes = {
  segmented: {
    group: "grid auto-cols-fr grid-flow-col gap-1 rounded-lg bg-accent p-1",
    choice:
      "h-10 rounded-md px-2 text-sm font-medium text-muted-foreground hover:text-foreground has-checked:bg-card has-checked:text-foreground dark:has-checked:bg-background",
  },
  swatches: {
    group: "grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1",
    choice: "h-11 rounded-lg text-muted-foreground hover:bg-accent has-checked:bg-primary has-checked:text-primary-foreground",
  },
};

/** One choice out of a few, all visible: tabs for a type or status, or a grid of icons. */
export function ChoiceField({
  name,
  label,
  hint,
  hideLabel,
  choices,
  defaultValue,
  onValueChange,
  shape = "segmented",
}: Omit<FieldProps, "optional"> & {
  choices: Choice[];
  defaultValue: string;
  onValueChange?: (value: string) => void;
  shape?: keyof typeof shapes;
}) {
  const { id, error, control } = useField(name, hint);
  return (
    <fieldset className="min-w-0" aria-describedby={control["aria-describedby"]}>
      <legend className={cn("text-sm leading-none font-medium", hideLabel ? "sr-only" : "mb-2")}>{label}</legend>
      <div className={shapes[shape].group}>
        {choices.map((choice) => (
          <label
            key={choice.value}
            className={cn(
              "relative grid cursor-pointer place-items-center text-center transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
              shapes[shape].choice,
            )}
          >
            <input
              type="radio"
              name={name}
              value={choice.value}
              defaultChecked={choice.value === defaultValue}
              onChange={onValueChange && (() => onValueChange(choice.value))}
              className="absolute inset-0 cursor-pointer appearance-none outline-none"
            />
            {choice.visual}
            <span className={cn(choice.visual && "sr-only")}>{choice.label}</span>
          </label>
        ))}
      </div>
      <div className="mt-2 empty:hidden">
        <FieldNotes id={id} hint={hint} error={error} />
      </div>
    </fieldset>
  );
}
