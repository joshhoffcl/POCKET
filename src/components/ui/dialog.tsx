"use client";

import { AlertDialog } from "@base-ui/react/alert-dialog";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { type ReactNode, useCallback, useEffectEvent, useLayoutEffect, useState } from "react";
import { Button } from "./button";

/**
 * One dialog that several buttons can open for different jobs. `kind` outlives closing, so the content
 * stays put while it animates out. Put `key={dialog.key}` on the content: each opening starts fresh.
 */
export function useDialog<Kind extends string>(initial: Kind) {
  const [state, setState] = useState({ kind: initial, open: false, key: 0 });
  const show = useCallback((kind: Kind) => setState(({ key }) => ({ kind, open: true, key: key + 1 })), []);
  const setOpen = useCallback((open: boolean) => setState((current) => ({ ...current, open })), []);
  const close = useCallback(() => setOpen(false), [setOpen]);
  return { ...state, show, setOpen, close };
}

/** A sheet from the bottom on phones, centred on anything wider. */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  isConfirmation = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  /** Makes the person answer: clicking outside doesn't close it. */
  isConfirmation?: boolean;
  children: ReactNode;
}) {
  const Base = isConfirmation ? AlertDialog : BaseDialog;

  // Next.js hides the page you leave instead of unmounting it. Close, so it isn't open on return.
  const closeOnLeave = useEffectEvent(() => onOpenChange(false));
  useLayoutEffect(() => () => closeOnLeave(), []);

  return (
    <Base.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <Base.Portal>
        <Base.Backdrop className="fixed inset-0 z-50 bg-black/40 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Base.Popup className="fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-2xl bg-popover p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-popover-foreground shadow-lg outline-none transition duration-200 ease-out data-ending-style:translate-y-10 data-ending-style:opacity-0 data-starting-style:translate-y-10 data-starting-style:opacity-0 motion-reduce:transition-none sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[calc(100vw-3rem)] sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6 sm:data-ending-style:-translate-y-[48%] sm:data-starting-style:-translate-y-[48%]">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <Base.Title className="text-lg font-semibold tracking-tight wrap-anywhere">{title}</Base.Title>
              {description && (
                <Base.Description className="text-sm text-muted-foreground wrap-anywhere">{description}</Base.Description>
              )}
            </div>
            {!isConfirmation && (
              <Base.Close render={<Button variant="ghost" className="-mt-2 -mr-2 size-11 rounded-full" />}>
                <X aria-hidden="true" className="size-5" />
                <span className="sr-only">Close</span>
              </Base.Close>
            )}
          </div>
          {children}
        </Base.Popup>
      </Base.Portal>
    </Base.Root>
  );
}
