import { ItemIcon } from "@/components/item-icon";
import { cn } from "@/lib/utils";
import type { PocketShade } from "../schemas";
import type { PocketSummary } from "../types";

/** The same in both themes, so a pocket always looks like itself. The ring keeps black and white visible on cards. */
export const shadeClasses: Record<PocketShade, string> = {
  black: "bg-neutral-900 text-neutral-50 inset-ring inset-ring-input",
  graphite: "bg-neutral-600 text-neutral-50 inset-ring inset-ring-input",
  gray: "bg-neutral-400 text-neutral-950 inset-ring inset-ring-input",
  silver: "bg-neutral-200 text-neutral-950 inset-ring inset-ring-input",
  white: "bg-white text-neutral-950 inset-ring inset-ring-input",
};

export function PocketIcon({ pocket, className }: { pocket: Pick<PocketSummary, "icon" | "color">; className?: string }) {
  return <ItemIcon name={pocket.icon} className={cn(shadeClasses[pocket.color], className)} />;
}
