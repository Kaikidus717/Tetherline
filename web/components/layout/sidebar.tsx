"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useHealthQuery } from "@/hooks/use-sandbox-queries";
import { navItems } from "@/lib/navigation";
import { useSessionStore } from "@/lib/stores/session-store";
import { cn } from "@/lib/utils";

import { BrandWordmark } from "./brand-wordmark";

export function SidebarNavigation({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <nav className="flex flex-1 flex-col" aria-label="Primary navigation">
      <div className="px-3 pb-2 pt-1 text-[11px] font-medium text-faint">Workspace</div>
      <div className="space-y-0.5">
        {navItems.map((item) => {
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group relative flex min-h-[44px] items-center gap-2.5 rounded-[2px] px-3 text-[12.5px] font-medium transition-colors duration-150",
                active
                  ? "bg-elevated/65 text-ink"
                  : "text-muted hover:bg-elevated/30 hover:text-ink",
              )}
            >
              {active ? (
                <span
                  className="absolute inset-y-1.5 left-0 w-[2px] bg-accent"
                  aria-hidden="true"
                />
              ) : null}
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0",
                  active ? "text-accent" : "text-faint group-hover:text-muted",
                )}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function SidebarFooter() {
  const health = useHealthQuery();
  const session = useSessionStore((state) => state.session);
  const label = useSessionStore((state) => state.label);

  const service = health.isLoading
    ? { label: "Syncing", tone: "bg-muted" }
    : health.isError
      ? { label: "Offline", tone: "bg-danger" }
      : health.data?.ok
        ? { label: "Online", tone: "bg-accent" }
        : { label: "Unhealthy", tone: "bg-danger" };

  return (
    <div className="border-t border-line p-3">
      <div className="border border-line bg-raised/60 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="marker text-ink">LiteSVM</span>
          <span className="flex items-center gap-1.5 text-[10px] text-warning">
            <span className="h-1.5 w-1.5 bg-warning" aria-hidden="true" />
            LOCAL · NOT LIVE
          </span>
        </div>

        <dl className="mt-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[11px] text-muted">Service</dt>
            <dd className="flex items-center gap-1.5 text-[11px] text-ink">
              <span className={cn("h-1.5 w-1.5", service.tone)} aria-hidden="true" />
              {service.label}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[11px] text-muted">Session</dt>
            <dd className={cn("mono text-[11px]", session ? "text-ink" : "text-faint")}>
              {session ? (label ?? "Active") : "None"}
            </dd>
          </div>
          {health.data ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[11px] text-muted">Capacity</dt>
                <dd className="mono text-[11px] text-muted">
                  {health.data.sessions}/{health.data.maxSessions}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[11px] text-muted">Sandbox</dt>
                <dd className="mono text-[11px] text-muted">{health.data.versions.sandbox}</dd>
              </div>
            </>
          ) : null}
        </dl>
      </div>

    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[224px] flex-col border-r border-line bg-[#090e14] lg:flex">
      <div className="flex h-14 items-center border-b border-line px-4">
        <BrandWordmark />
      </div>
      <div className="flex flex-1 flex-col overflow-y-auto p-2">
        <SidebarNavigation />
      </div>
      <SidebarFooter />
    </aside>
  );
}
