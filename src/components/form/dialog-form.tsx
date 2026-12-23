"use client";

import type { ComponentProps } from "react";
import { toast } from "sonner";
import { ActionForm } from "./action-form";

/** A form inside a `Dialog`. Success closes it and shows a toast. Errors keep it open with everything typed. */
export function DialogForm({
  onClose,
  onSaved,
  ...props
}: Omit<ComponentProps<typeof ActionForm>, "onSuccess" | "onCancel"> & { onClose: () => void; onSaved?: () => void }) {
  return (
    <ActionForm
      {...props}
      onCancel={onClose}
      onSuccess={(state) => {
        toast.success(state.message);
        onClose();
        onSaved?.();
      }}
    />
  );
}
