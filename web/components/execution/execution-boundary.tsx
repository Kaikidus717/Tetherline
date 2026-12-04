"use client";

import { Dumbbell, type DumbbellRow } from "@/components/charts/dumbbell";
import { StatusPill } from "@/components/shared/status-pill";
import { VerdictBanner, type VerdictKind } from "@/components/shared/verdict-banner";
import type { ExecutionEvidence } from "@/hooks/use-execution";
import type { PositionResponse, SessionInfo } from "@/lib/api";
import { formatBaseLots, formatQuoteLots } from "@/lib/format";

function stateIsUnchanged(state: {
  traderBytesUnchanged: boolean;
  mandateBytesUnchanged: boolean;
  positionUnchanged: boolean;
  marginUnchanged: boolean;
  mandateCountersUnchanged: boolean;
  ordersUsedBefore: string;
  ordersUsedAfter: string;
  lastOrderSlotBefore: string;
  lastOrderSlotAfter: string;
}): boolean {
  return (
    state.traderBytesUnchanged &&
    state.mandateBytesUnchanged &&
    state.positionUnchanged &&
    state.marginUnchanged &&
    state.mandateCountersUnchanged &&
    state.ordersUsedBefore === state.ordersUsedAfter &&
    state.lastOrderSlotBefore === state.lastOrderSlotAfter
  );
}

export function ExecutionBoundary({
  session,
  simulation,
  execution,
  position,
}: {
  session: SessionInfo | null;
  simulation: ExecutionEvidence | null;
  execution: ExecutionEvidence | null;
  position: PositionResponse | undefined;
}) {
  const active = execution ?? simulation;
  const decimals = session?.market.quoteDecimals ?? 0;

  if (!active) {
    return (
      <section className="panel" aria-labelledby="boundary-heading">
        <div className="panel-header">
          <h2 id="boundary-heading" className="panel-title">
            Before and after
          </h2>
          <span className="text-[12px] text-faint">Not run</span>
        </div>
        <div className="px-6 py-8">
          <div className="flex items-center gap-3" aria-hidden="true">
            <span className="h-3 w-3 rounded-full border-2 border-muted/50" />
            <span className="w-16 border-t border-dashed border-line-strong" />
            <span className="h-3 w-3 rounded-full border border-line-strong bg-line" />
            <span className="ml-4 h-3 w-3 rounded-full border-2 border-muted/50" />
            <span className="w-10 border-t border-dashed border-line-strong" />
            <span className="h-3 w-3 rounded-full border border-line-strong bg-line" />
          </div>
          <p className="mt-4 text-[14px] text-muted">
            Run a simulation to see before and after.
          </p>
        </div>
      </section>
    );
  }

  const { response, mode } = active;
  const isSimulation = mode === "simulate";
  const accepted = response.accepted;
  const unchanged = stateIsUnchanged(response.state);
  const pre = response.pre;
  const post = response.post;
  const currentPosition = position?.position;
  const previewPosition = isSimulation ? response.postPosition : null;

  const rows: DumbbellRow[] = [
    {
      label: "Collateral",
      pre: pre.collateralQuoteLots,
      post: post.collateralQuoteLots,
      format: (value) => formatQuoteLots(value, decimals),
      group: "quote",
    },
    {
      label: "Free collateral",
      pre: pre.freeCollateralQuoteLots,
      post: post.freeCollateralQuoteLots,
      format: (value) => formatQuoteLots(value, decimals),
      group: "quote",
    },
    {
      label: "Initial margin",
      pre: pre.initialMarginQuoteLots,
      post: post.initialMarginQuoteLots,
      format: (value) => formatQuoteLots(value, decimals),
      group: "quote",
    },
    {
      label: "Maintenance margin",
      pre: pre.maintenanceMarginQuoteLots,
      post: post.maintenanceMarginQuoteLots,
      format: (value) => formatQuoteLots(value, decimals),
      group: "quote",
    },
  ];

  if (isSimulation && currentPosition) {
    rows.push({
      label: "Position",
      pre: currentPosition.baseLots,
      post: previewPosition ? previewPosition.baseLots : null,
      format: (value) => formatBaseLots(value),
      group: "position",
    });
  }

  const postKind = isSimulation ? "preview" : accepted ? "committed" : "attempted";
  const postLabel =
    postKind === "preview" ? "Preview" : postKind === "committed" ? "Committed" : "Attempted";
  const verdict: VerdictKind = isSimulation
    ? accepted
      ? "sim-pass"
      : "sim-refused"
    : accepted
      ? "committed"
      : unchanged
        ? "rejected-rollback"
        : "rollback-incomplete";

  return (
    <div className="space-y-4">
      <VerdictBanner kind={verdict} />
      <section className="panel" aria-labelledby="boundary-heading">
        <div className="panel-header">
          <div>
            <h2 id="boundary-heading" className="panel-title">
              Before and after
            </h2>
            <p className="mt-0.5 text-[12px] text-faint">
              Quote values share one axis; position uses its own.
            </p>
          </div>
          <div className="flex items-center gap-3 text-[12px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full border-2 border-muted" aria-hidden="true" />
              Before
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={
                  postKind === "preview"
                    ? "h-3 w-3 rounded-full border border-warning bg-warning"
                    : postKind === "committed"
                      ? "h-3 w-3 rounded-full border border-success bg-success"
                      : "h-3 w-3 rounded-full border border-dashed border-danger"
                }
                aria-hidden="true"
              />
              {postLabel}
            </span>
          </div>
        </div>

        <Dumbbell rows={rows} postLabel={postLabel} postKind={postKind} />

        {postKind === "attempted" && response.refusal ? (
          <div className="border-t border-line bg-danger/[0.04] px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[14px] font-medium text-danger">
                Refused by {response.refusal.rule ?? response.refusal.name}
              </span>
              {unchanged ? <StatusPill tone="success" label="State unchanged" /> : null}
            </div>
            <p className="mt-1 text-[13px] leading-5 text-muted">{response.refusal.message}</p>
          </div>
        ) : null}

        <div className="border-t border-line px-4 py-2.5">
          <p className="text-[12px] leading-4 text-faint">
            {postKind === "preview"
              ? "Preview values come from the read-only path and are not committed account state."
              : postKind === "committed"
                ? "Committed values come from the actual put transaction."
                : "Attempted values are returned before the rejection; they are not account state. The proof grid below compares the actual before/after reads."}
          </p>
        </div>
      </section>
    </div>
  );
}
