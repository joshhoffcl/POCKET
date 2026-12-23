import { BriefcaseBusiness, Heart, House, type LucideIcon, PartyPopper, Plane, Shapes } from "lucide-react";
import { RoundIcon } from "@/components/item-icon";
import type { SpaceType } from "../schemas";

const icons: Record<SpaceType, LucideIcon> = {
  family: House,
  couple: Heart,
  friends: PartyPopper,
  travel: Plane,
  project: BriefcaseBusiness,
  custom: Shapes,
};

export function SpaceIcon({ type, className }: { type: SpaceType; className?: string }) {
  return <RoundIcon icon={icons[type]} className={className} />;
}
