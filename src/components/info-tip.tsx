"use client";

import { Popover } from "@base-ui/react/popover";
import { Info } from "lucide-react";

/** A short explanation behind an icon. Opens on click, so it also works on touch screens. */
export function InfoTip({ about, children }: { about: string; children: string }) {
  return (
    <Popover.Root>
      <Popover.Trigger
        openOnHover
        delay={200}
        aria-label={`About ${about.toLowerCase()}`}
        className="-my-1.5 inline-grid size-7 shrink-0 cursor-pointer place-items-center rounded-full align-middle text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Info aria-hidden="true" className="size-3.5" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={6} collisionPadding={16} className="z-50">
          <Popover.Popup className="max-w-72 rounded-xl border bg-popover p-3.5 text-[0.8125rem] text-popover-foreground shadow-md outline-none">
            <Popover.Title className="font-semibold">{about}</Popover.Title>
            <Popover.Description className="mt-1 text-muted-foreground">{children}</Popover.Description>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
