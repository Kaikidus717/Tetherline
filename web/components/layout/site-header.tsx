"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Copy } from "lucide-react";

import { useHealthQuery, useSandboxQueries } from "@/hooks/use-sandbox-queries";
import { useAgentActivity } from "@/hooks/use-agent-activity";
import { formatDuration, shortRef } from "@/lib/format";
import { navItems } from "@/lib/navigation";
import { useSessionStore } from "@/lib/stores/session-store";
import { cn } from "@/lib/utils";

import { BrandWordmark } from "./brand-wordmark";

type AgentState = {
  label: string;
  short: string;
  tone: "success" | "warning" | "danger" | "neutral";
  lastActionAt: number | null;
};

function useAgentState(): AgentState {
  const session = useSessionStore((state) => state.session);
  const { limits } = useSandboxQueries();
  const activity = useAgentActivity();

  if (!session) {
    return { label: "Agent: not connected", short: "Not connected", tone: "neutral", lastActionAt: null };
  }
  if (limits.isLoading) {
    return { label: "Agent: syncing", short: "Syncing", tone: "neutral", lastActionAt: null };
  }
  if (limits.isError) {
    return { label: "Agent: unavailable", short: "Unavailable", tone: "danger", lastActionAt: null };
  }
  if (limits.data?.expired) {
    return { label: "Agent: expired", short: "Expired", tone: "danger", lastActionAt: null };
  }
  if (limits.data?.paused) {
    return { label: "Agent: paused", short: "Paused", tone: "warning", lastActionAt: null };
  }
  const recent =
    activity.lastExternalActionAt !== null &&
    Date.now() - activity.lastExternalActionAt < 15 * 60_000;
  if (recent) {
    return {
      label: "Agent connected",
      short: "Connected",
      tone: "success",
      lastActionAt: activity.lastExternalActionAt,
    };
  }
  return { label: "Agent: ready", short: "Ready", tone: "neutral", lastActionAt: null };
}

const toneStyles: Record<AgentState["tone"], { dot: string; text: string }> = {
  success: { dot: "bg-success", text: "text-success" },
  warning: { dot: "bg-warning", text: "text-warning" },
  danger: { dot: "bg-danger", text: "text-danger" },
  neutral: { dot: "bg-faint", text: "text-muted" },
};

function StatusMenu() {
  const agent = useAgentState();
  const health = useHealthQuery();
  const session = useSessionStore((state) => state.session);
  const sessionId = useSessionStore((state) => state.sessionId);
  const label = useSessionStore((state) => state.label);
  const sandbox = health.isLoading
    ? "Checking"
    : health.isError
      ? "Offline"
      : health.data?.ok
        ? "Online"
        : "Unhealthy";

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={agent.label}
        className="inline-flex h-11 max-w-[190px] shrink-0 items-center gap-2 rounded-md border border-control/70 bg-elevated/60 px-2.5 text-[12.5px] font-medium text-ink transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:h-9 sm:px-3"
      >
        <span
          className={cn("h-2 w-2 shrink-0 rounded-full", toneStyles[agent.tone].dot)}
          aria-hidden="true"
        />
        <span role="status" aria-live="polite" className="min-w-0 truncate">
          <span className="xl:hidden">{agent.short}</span>
          <span className="hidden xl:inline">{agent.label}</span>
        </span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-faint" aria-hidden="true" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 w-72 rounded-lg border border-line-strong bg-elevated p-4 shadow-xl shadow-black/40"
        >
          <dl className="space-y-3 text-[13px]">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Session</dt>
              <dd className="text-right text-ink">
                {session && label
                  ? `${label} · ${formatDuration(session.ttlSeconds)} TTL`
                  : "None"}
              </dd>
            </div>
            {sessionId ? (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Session ID</dt>
                <dd className="flex min-w-0 items-center gap-1.5">
                  <span className="mono truncate text-[12px] text-ink" title={sessionId}>
                    {shortRef(sessionId, 8, 6)}
                  </span>
                  <button
                    type="button"
                    aria-label="Copy session ID"
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-faint transition-colors hover:bg-background hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    onClick={() => {
                      void navigator.clipboard?.writeText(sessionId);
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </dd>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Agent</dt>
              <dd className={cn("font-medium", toneStyles[agent.tone].text)}>{agent.label}</dd>
            </div>
            {agent.lastActionAt ? (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Last external action</dt>
                <dd className="mono text-[12px] text-ink">
                  {Math.max(1, Math.round((Date.now() - agent.lastActionAt) / 1000))}s ago
                </dd>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Service</dt>
              <dd className="text-right text-ink">
                Sandbox {sandbox}
                {health.data ? (
                  <span className="mono ml-1.5 text-faint">{health.data.versions.sandbox}</span>
                ) : null}
              </dd>
            </div>
          </dl>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-background/90 backdrop-blur">
      <div className="relative mx-auto flex h-16 w-full max-w-[1440px] items-center gap-3 px-4 sm:gap-6 sm:px-8">
        <BrandWordmark className="shrink-0" />

        <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-4 xl:gap-7">
          <nav aria-label="Primary navigation" className="hidden items-center gap-4 md:flex xl:gap-7">
            {navItems.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative whitespace-nowrap py-2 text-[14px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                    active ? "font-medium text-ink" : "text-muted hover:text-ink",
                  )}
                >
                  {item.label}
                  {active ? (
                    <span
                      className="absolute inset-x-0 -bottom-[15px] h-0.5 rounded-full bg-accent"
                      aria-hidden="true"
                    />
                  ) : null}
                </Link>
              );
            })}
          </nav>

          <span className="hidden items-center gap-1.5 whitespace-nowrap rounded-full border border-warning/40 bg-warning/10 px-3 py-1 text-[12px] font-medium text-warning lg:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-warning" aria-hidden="true" />
            Simulation
          </span>

          <StatusMenu />
        </div>
      </div>
    </header>
  );
}
