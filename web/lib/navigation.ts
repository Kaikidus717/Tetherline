import {
  History,
  LayoutDashboard,
  Server,
  ShieldCheck,
  Terminal,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
}

export const navItems: NavItem[] = [
  {
    href: "/",
    label: "Overview",
    shortLabel: "Overview",
    icon: LayoutDashboard,
  },
  {
    href: "/execution",
    label: "Execute",
    shortLabel: "Execute",
    icon: Terminal,
  },
  {
    href: "/risk",
    label: "Limits",
    shortLabel: "Limits",
    icon: ShieldCheck,
  },
  {
    href: "/history",
    label: "History",
    shortLabel: "History",
    icon: History,
  },
  {
    href: "/infrastructure",
    label: "System",
    shortLabel: "System",
    icon: Server,
  },
];

export function navItemFor(pathname: string): NavItem {
  return (
    navItems.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href),
    ) ?? navItems[0]
  );
}
