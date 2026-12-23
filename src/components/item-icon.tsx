import {
  Baby,
  Bike,
  BookOpen,
  Camera,
  Car,
  Gem,
  Gift,
  GraduationCap,
  HeartPulse,
  House,
  Laptop,
  type LucideIcon,
  Music,
  PawPrint,
  PiggyBank,
  Plane,
  Shield,
  ShoppingBag,
  Smartphone,
  Target,
  Umbrella,
  Utensils,
  Wallet,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";

/** Icons a person can pick for a goal or a pocket. The name is what gets stored. */
const icons: Record<string, [label: string, icon: LucideIcon]> = {
  target: ["Target", Target],
  "piggy-bank": ["Piggy bank", PiggyBank],
  wallet: ["Wallet", Wallet],
  shield: ["Shield", Shield],
  umbrella: ["Umbrella", Umbrella],
  house: ["House", House],
  car: ["Car", Car],
  bike: ["Bike", Bike],
  plane: ["Plane", Plane],
  camera: ["Camera", Camera],
  laptop: ["Laptop", Laptop],
  smartphone: ["Phone", Smartphone],
  "graduation-cap": ["Graduation cap", GraduationCap],
  "book-open": ["Book", BookOpen],
  "heart-pulse": ["Health", HeartPulse],
  baby: ["Baby", Baby],
  "paw-print": ["Pet", PawPrint],
  gift: ["Gift", Gift],
  gem: ["Gem", Gem],
  "shopping-bag": ["Shopping bag", ShoppingBag],
  utensils: ["Food", Utensils],
  music: ["Music", Music],
  zap: ["Electricity", Zap],
};

export const iconChoices = Object.entries(icons).map(([value, [label, Icon]]) => ({
  value,
  label,
  visual: <Icon aria-hidden="true" className="size-5" />,
}));

/** The icon someone picked for a goal or a pocket. */
export function ItemIcon({ name, className }: { name: string; className?: string }) {
  return <RoundIcon icon={Object.hasOwn(icons, name) ? icons[name][1] : Target} className={className} />;
}

export function RoundIcon({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
  return (
    <span className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-muted text-primary", className)}>
      <Icon aria-hidden="true" className="size-5" />
    </span>
  );
}
