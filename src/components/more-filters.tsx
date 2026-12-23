"use client";

import { SlidersHorizontal } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** On phones the less common filters fold away behind a button. From `lg` up they sit in the form's grid. */
export function MoreFilters({ activeCount, children }: { activeCount: number; children: ReactNode }) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(activeCount > 0);
  return (
    <>
      <Button
        variant="outline"
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={() => setIsOpen(!isOpen)}
        className="h-11 px-4 lg:hidden"
      >
        <SlidersHorizontal aria-hidden="true" />
        Filters{activeCount > 0 && ` (${activeCount})`}
      </Button>
      <div id={id} className={cn("col-span-full grid-cols-2 gap-3 lg:contents", isOpen ? "grid" : "hidden")}>
        {children}
      </div>
    </>
  );
}
