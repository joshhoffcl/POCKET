import {
  ArrowLeftRight,
  ChartColumn,
  Gauge,
  LayoutDashboard,
  type LucideIcon,
  MessagesSquare,
  Settings,
  Target,
  Users,
  Wallet,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  /** Used where space is tight: the tablet rail and the mobile tab bar. */
  shortLabel: string;
  icon: LucideIcon;
  /** Shown in the mobile tab bar. Everything else sits behind "More". */
  mobileTab?: boolean;
};

export const personalNav: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", shortLabel: "Home", icon: LayoutDashboard, mobileTab: true },
  { href: "/transactions", label: "Transactions", shortLabel: "Transactions", icon: ArrowLeftRight, mobileTab: true },
  { href: "/goals", label: "Savings goals", shortLabel: "Goals", icon: Target, mobileTab: true },
  { href: "/budgets", label: "Budgets", shortLabel: "Budgets", icon: Gauge },
  { href: "/pockets", label: "My Pockets", shortLabel: "Pockets", icon: Wallet },
  { href: "/insights", label: "Insights", shortLabel: "Insights", icon: ChartColumn },
  { href: "/assistant", label: "Assistant", shortLabel: "Assistant", icon: MessagesSquare },
];

export const sharedNav: NavItem[] = [
  { href: "/spaces", label: "Shared Spaces", shortLabel: "Spaces", icon: Users, mobileTab: true },
];

export const settingsNav: NavItem = {
  href: "/settings",
  label: "Settings",
  shortLabel: "Settings",
  icon: Settings,
};

const allItems = [...personalNav, ...sharedNav, settingsNav];
export const mobileTabs = allItems.filter((item) => item.mobileTab);
export const mobileMore = allItems.filter((item) => !item.mobileTab);
