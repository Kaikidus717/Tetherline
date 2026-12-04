"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { navItems } from "@/lib/navigation";
import { cn } from "@/lib/utils";

export function MobileBottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Mobile primary navigation"
      className="fixed inset-x-3 bottom-3 z-40 rounded-2xl border border-line-strong/50 bg-surface/70 shadow-xl shadow-black/30 backdrop-blur-xl md:hidden"
    >
      <ul className="grid grid-cols-5 gap-1 p-1.5">
        {navItems.map((item) => {
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <li key={item.href} className="min-w-0">
              <Link
                href={item.href}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent",
                  active
                    ? "bg-elevated/80 text-ink"
                    : "text-muted hover:bg-elevated/40 hover:text-ink",
                )}
              >
                <Icon
                  className={cn("h-5 w-5", active ? "text-accent" : "text-current")}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span
                  className={cn(
                    "max-w-full truncate px-1 text-[12px] leading-none",
                    active ? "font-medium text-ink" : "text-muted",
                  )}
                >
                  {item.shortLabel}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
