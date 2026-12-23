"use client";

import { LoaderCircle } from "lucide-react";
import { createContext, type ReactNode, startTransition, useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { connectionLost, withConnection } from "@/lib/connection";
import type { FormAction, FormState } from "@/lib/form-state";
import { cn } from "@/lib/utils";
import { FormMessage } from "./form-message";

/** Lets fields find their own error and last value by name. */
export const FormStateContext = createContext<FormState>({});

export function ActionForm({
  action,
  submitLabel,
  pendingLabel,
  children,
  className,
  buttonClassName = "w-full",
  variant,
  onSuccess,
  onCancel,
  cancelLabel = "Cancel",
}: {
  action: FormAction;
  submitLabel: string;
  pendingLabel: string;
  children?: ReactNode;
  className?: string;
  buttonClassName?: string;
  variant?: "default" | "outline";
  /** For forms in a dialog. They also keep what was typed after an error, which React otherwise clears. */
  onSuccess?: (state: FormState) => void;
  /** Adds a Cancel button. */
  onCancel?: () => void;
  cancelLabel?: string;
}) {
  const [state, formAction, isPending] = useActionState<FormState, FormData>(
    // Without `onSuccess` the action is passed as is, so the form also works before JavaScript loads.
    onSuccess
      ? async (previous, formData) => {
          const next = await withConnection(action)(previous, formData);
          if (next.status === "success") onSuccess(next);
          return next;
        }
      : action,
    {},
  );
  const formRef = useRef<HTMLFormElement>(null);
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [state]);

  return (
    <form
      ref={formRef}
      action={onSuccess ? undefined : formAction}
      onSubmit={(event) => {
        if (onSuccess) {
          event.preventDefault();
          const formData = new FormData(event.currentTarget);
          startTransition(() => formAction(formData));
        } else {
          setIsOffline(!navigator.onLine);
          if (!navigator.onLine) event.preventDefault();
        }
      }}
      noValidate
      className={cn("space-y-5", className)}
    >
      <FormStateContext value={state}>{children}</FormStateContext>
      <FormMessage status={isOffline ? "error" : state.status}>{isOffline ? connectionLost : state.message}</FormMessage>
      <div className={cn(onCancel && "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end")}>
        {onCancel && (
          <Button variant="outline" disabled={isPending} onClick={onCancel} className="h-11 px-5">
            {cancelLabel}
          </Button>
        )}
        <Button
          type="submit"
          variant={variant}
          disabled={isPending}
          className={cn("h-11 px-5", onCancel ? "w-full sm:w-auto" : buttonClassName)}
        >
          {isPending && <LoaderCircle aria-hidden="true" className="animate-spin" />}
          {isPending ? pendingLabel : submitLabel}
        </Button>
      </div>
    </form>
  );
}
