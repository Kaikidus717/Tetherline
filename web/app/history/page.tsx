"use client";

import Link from "next/link";
import { Activity, Search } from "lucide-react";
import { Suspense, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { ExecutionDetail } from "@/components/history/execution-detail";
import { ExecutionFilters } from "@/components/history/execution-filters";
import { ExecutionTable } from "@/components/history/execution-table";
import { OutcomeSummary } from "@/components/history/outcome-summary";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { useHistoryStore } from "@/lib/stores/history-store";
import { useAgentActivityStore } from "@/lib/stores/agent-activity";

export default function HistoryPage() {
  return (
    <Suspense fallback={<div className="h-40 border border-line bg-surface" />}>
      <HistoryContent />
    </Suspense>
  );
}

function HistoryContent() {
  const records = useHistoryStore((state) => state.records);
  const activity = useAgentActivityStore();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [result, setResult] = useState("all");
  const [mode, setMode] = useState("all");
  const [search, setSearch] = useState("");

  const selectedId = params.get("execution");
  const selected = records.find((record) => record.id === selectedId) ?? null;

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return records.filter((record) => {
      if (result === "committed" && record.outcome !== "executed") return false;
      if (result === "rolled_back" && record.outcome !== "rejected") return false;
      if (mode !== "all" && record.mode !== mode) return false;
      if (!needle) return true;
      const signature = record.response.execution.signature ?? "";
      const reason = record.response.refusal?.rule ?? record.response.refusal?.name ?? "";
      return (
        record.id.toLowerCase().includes(needle) ||
        signature.toLowerCase().includes(needle) ||
        record.symbol.toLowerCase().includes(needle) ||
        record.outcome.toLowerCase().includes(needle) ||
        record.request.priceInTicks.includes(needle) ||
        reason.toLowerCase().includes(needle)
      );
    });
  }, [mode, records, result, search]);

  const selectRecord = (id: string) => {
    const next = new URLSearchParams(params.toString());
    next.set("execution", id);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    if (window.matchMedia("(max-width: 1023px)").matches) {
      window.setTimeout(() => {
        document.getElementById("record-detail")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 60);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="History"
        subtitle="Simulations, executions and refusals from this session."
        actions={
          <Button asChild variant="secondary">
            <Link href="/execution">Open Execution Terminal</Link>
          </Button>
        }
      />

      <OutcomeSummary records={records} />

      <div className="flex items-start gap-2.5 border border-line bg-surface px-3 py-2.5">
        <span className="mt-1 h-1.5 w-1.5 shrink-0 bg-warning" aria-hidden="true" />
        <p className="text-[11px] leading-5 text-muted">
          <span className="font-medium text-ink">Browser-session memory only.</span> Records are
          lost on reload or a new session. They are not a permanent server-side audit log.
        </p>
      </div>

      {activity.lastExternalActionAt ? (
        <div className="flex items-start gap-2.5 border border-line border-l-2 border-l-success bg-success/[0.04] px-3 py-2.5">
          <span className="mt-1 h-1.5 w-1.5 shrink-0 bg-success" aria-hidden="true" />
          <p className="text-[11px] leading-5 text-muted">
            <span className="font-medium text-ink">Agent activity detected.</span> An external MCP
            request changed ordersUsed to {activity.ordersUsed} at{" "}
            <span className="mono">
              {new Date(activity.lastExternalActionAt).toISOString().slice(11, 19)} UTC
            </span>
            . The sandbox API does not expose that request&rsquo;s side, size or price, so no order
            row is fabricated.
          </p>
        </div>
      ) : null}

      <div className="grid items-start gap-4 xl:grid-cols-12">
        <section className="panel min-w-0 xl:col-span-8" aria-labelledby="records-heading">
          <div className="panel-header">
            <div>
              <h2 id="records-heading" className="panel-title">
                Records
              </h2>
              <p className="mt-0.5 text-[10.5px] text-faint">
                {filtered.length} shown · {records.length} total
              </p>
            </div>
          </div>

          <div className="border-b border-line px-4 py-2.5">
            <ExecutionFilters
              result={result}
              onResultChange={setResult}
              mode={mode}
              onModeChange={setMode}
              search={search}
              onSearchChange={setSearch}
            />
          </div>

          {records.length === 0 ? (
            <div>
              <EmptyState
                icon={Activity}
                title="No execution records"
                description="Simulate or execute an order in the terminal. Only actual API responses are recorded."
                className="py-10"
              />
              <div className="px-4 pb-8 text-center">
                <Button asChild variant="primary">
                  <Link href="/">Run the demo</Link>
                </Button>
              </div>
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No matching records"
              description="Adjust the outcome, mode or search filters. Clearing the filters restores the full session list."
              className="py-10"
            />
          ) : (
            <ExecutionTable
              records={filtered}
              selectedId={selected?.id ?? null}
              onSelect={selectRecord}
            />
          )}
        </section>

        <aside
          id="record-detail"
          className="min-w-0 scroll-mt-28 xl:col-span-4 xl:sticky xl:top-[72px]"
        >
          {selected ? (
            <ExecutionDetail record={selected} />
          ) : (
            <section className="panel" aria-labelledby="inspector-heading">
              <div className="panel-header">
                <h2 id="inspector-heading" className="panel-title">
                  Record inspector
                </h2>
              </div>
              <div className="px-4 py-6">
                <p className="text-[12px] leading-5 text-muted">
                  {records.length > 0
                    ? "Select Inspect on a record to view its request, margin snapshots, refusal payload and state proof."
                    : "The inspector opens after the first recorded execution."}
                </p>
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
