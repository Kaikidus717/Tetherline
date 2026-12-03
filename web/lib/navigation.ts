import {
  Activity,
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
    label: "Command Center",
    shortLabel: "Overview",
    icon: LayoutDashboard,
  },
  {
    href: "/execution",
    label: "Execution Terminal",
    shortLabel: "Execution",
    icon: Terminal,
  },
  {
    href: "/risk",
    label: "Risk & Mandates",
    shortLabel: "Risk",
    icon: ShieldCheck,
  },
  {
    href: "/history",
    label: "Execution History",
    shortLabel: "History",
    icon: Activity,
  },
  {
    href: "/infrastructure",
    label: "Infrastructure",
    shortLabel: "Infrastructure",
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
