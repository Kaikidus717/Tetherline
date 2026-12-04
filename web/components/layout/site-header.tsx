"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useHealthQuery, useSandboxQueries } from "@/hooks/use-sandbox-queries";
import { navItems } from "@/lib/navigation";
import { useSessionStore } from "@/lib/stores/session-store";
import { cn } from "@/lib/utils";

import { BrandWordmark } from "./brand-wordmark";
import { EnvironmentBadge } from "./environment-badge";
import { SessionIndicator } from "./session-indicator";

type AgentState = {
  label: string;
  tone: "success" | "warning" | "danger" | "neutral";
};

function useAgentState(): AgentState {
  const session = useSessionStore((state) => state.session);
  const { limits } = useSandboxQueries();

  if (!session) return { label: "No agent", tone: "neutral" };
  if (limits.isLoading) return { label: "Syncing", tone: "neutral" };
  if (limits.isError) return { label: "Unavailable", tone: "danger" };
  if (limits.data?.expired) return { label: "Expired", tone: "danger" };
  if (limits.data?.paused) return { label: "Paused", tone: "warning" };
  return { label: "Active", tone: "success" };
}

const agentTone: Record<AgentState["tone"], { dot: string; text: string }> = {
  success: { dot: "bg-accent", text: "text-accent" },
  warning: { dot: "bg-warning", text: "text-warning" },
  danger: { dot: "bg-danger", text: "text-danger" },
  neutral: { dot: "bg-faint", text: "text-muted" },
};

function AgentStatus() {
  const agent = useAgentState();
  return (
    <div
      className="flex items-center gap-1.5"
      role="status"
      aria-live="polite"
      aria-label={`Agent status: ${agent.label}`}
    >
      <span className={cn("h-1.5 w-1.5 shrink-0", agentTone[agent.tone].dot)} aria-hidden="true" />
      <span className={cn("text-[11px] font-medium", agentTone[agent.tone].text)}>
        {agent.label}
      </span>
    </div>
  );
}

function SandboxStatus() {
  const health = useHealthQuery();
  const status = health.isLoading
    ? { label: "Syncing", tone: "bg-faint", text: "text-muted" }
    : health.isError
      ? { label: "Offline", tone: "bg-danger", text: "text-danger" }
      : health.data?.ok
        ? { label: "Online", tone: "bg-accent", text: "text-accent" }
        : { label: "Unhealthy", tone: "bg-danger", text: "text-danger" };

  return (
    <span className="inline-flex items-center gap-1.5" role="status" aria-live="polite">
      <span className={cn("h-1.5 w-1.5", status.tone)} aria-hidden="true" />
      <span className={cn("text-[10.5px]", status.text)}>Sandbox {status.label}</span>
      {health.data ? (
        <span className="mono text-[10px] text-faint">{health.data.versions.sandbox}</span>
      ) : null}
    </span>
  );
}

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-background">
      <div className="w-full px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 border-b border-line py-1.5">
          <EnvironmentBadge />
          <span className="hidden h-3 w-px bg-line md:block" aria-hidden="true" />
          <SessionIndicator />
          <span className="hidden h-3 w-px bg-line md:block" aria-hidden="true" />
          <AgentStatus />
          <span className="hidden h-3 w-px bg-line md:block" aria-hidden="true" />
          <SandboxStatus />
          <span className="hidden h-3 w-px bg-line md:block" aria-hidden="true" />
          <span className="mono text-[9px] uppercase tracking-[0.06em] text-warning">
            Local simulation
          </span>
        </div>

        <div className="flex items-center gap-6">
          <BrandWordmark className="shrink-0 py-2" />
          <nav
            aria-label="Primary navigation"
            className="hidden min-w-0 flex-1 items-center justify-between gap-4 md:flex lg:gap-6"
          >
            {navItems.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative whitespace-nowrap border-b-2 py-2.5 text-[12px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                    active
                      ? "border-accent font-semibold text-ink"
                      : "border-transparent text-muted hover:text-ink",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
    </header>
  );
}
