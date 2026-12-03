"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import { usePathname } from "next/navigation";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSandboxQueries } from "@/hooks/use-sandbox-queries";
import { navItemFor } from "@/lib/navigation";
import { useSessionStore } from "@/lib/stores/session-store";
import { cn } from "@/lib/utils";

import { BrandWordmark } from "./brand-wordmark";
import { EnvironmentBadge } from "./environment-badge";
import { SessionIndicator } from "./session-indicator";
import { SidebarFooter, SidebarNavigation } from "./sidebar";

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

const toneDot: Record<AgentState["tone"], string> = {
  success: "bg-accent",
  warning: "bg-warning",
  danger: "bg-danger",
  neutral: "bg-faint",
};

const toneText: Record<AgentState["tone"], string> = {
  success: "text-accent",
  warning: "text-warning",
  danger: "text-danger",
  neutral: "text-muted",
};

function MobileNavigation() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-11 w-11 items-center justify-center rounded-[2px] text-muted transition-colors hover:bg-elevated hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:hidden"
        aria-label="Open navigation"
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Menu className="h-4 w-4" strokeWidth={1.75} />
      </button>
      <DialogContent className="left-0 top-0 h-full w-[280px] max-w-[85vw] translate-x-0 translate-y-0 rounded-none border-y-0 border-l-0 border-r border-line bg-[#090e14] p-0">
        <DialogHeader className="sr-only">
          <DialogTitle>Navigation</DialogTitle>
          <DialogDescription>Primary application navigation.</DialogDescription>
        </DialogHeader>
        <div className="flex h-14 items-center border-b border-line px-4">
          <BrandWordmark />
        </div>
        <div className="flex h-[calc(100%-3.5rem)] flex-col">
          <div className="flex-1 overflow-y-auto p-2">
            <SidebarNavigation onNavigate={() => setOpen(false)} />
          </div>
          <SidebarFooter />
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function Topbar() {
  const pathname = usePathname();
  const item = navItemFor(pathname);
  const agent = useAgentState();

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-background">
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2">
          <MobileNavigation />
          <div className="flex min-w-0 items-baseline gap-2">
            <span className="marker hidden text-faint sm:inline">TETHERLINE</span>
            <span className="hidden text-faint sm:inline" aria-hidden="true">
              /
            </span>
            <span className="truncate text-[13px] font-semibold text-ink">{item.label}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 sm:gap-3.5">
          <EnvironmentBadge className="hidden lg:flex" />
          <div className="hidden items-center border-l border-line pl-3 md:flex">
            <SessionIndicator />
          </div>
          <div
            className="flex items-center gap-1.5 border-l border-line pl-3"
            role="status"
            aria-live="polite"
          >
            <span
              className={cn("h-1.5 w-1.5 shrink-0", toneDot[agent.tone])}
              aria-hidden="true"
            />
            <span className={cn("text-[11px] font-medium", toneText[agent.tone])}>
              {agent.label}
            </span>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-line px-4 py-1.5 sm:hidden">
        <EnvironmentBadge />
        <SessionIndicator />
      </div>
    </header>
  );
}
