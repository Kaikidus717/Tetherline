"use client";

import type { ExecutionEvidence } from "@/hooks/use-execution";
import type { PositionResponse, SessionInfo } from "@/lib/api";
import { formatBaseLots, formatQuoteLots } from "@/lib/format";
import { toBigInt } from "@/lib/format";

import { StateBoundary, type PrePostMetric } from "./state-boundary";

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
  const isSimulation = active?.mode === "simulate";
  const decimals = session?.market.quoteDecimals ?? 0;

  if (!active) {
    return (
      <section className="panel" aria-labelledby="boundary-heading">
        <div className="panel-header">
          <h2 id="boundary-heading" className="panel-title">
            PRE / POST state boundary
          </h2>
          <span className="text-[10px] text-faint">Not run</span>
        </div>
        <p className="px-4 py-6 text-[12px] leading-5 text-muted">
          Run a simulation or a committed execution to compare the account before the request
          with the returned preview, committed state, or attempted and rolled-back state.
        </p>
      </section>
    );
  }

  const { response } = active;
  const pre = response.pre;
  const post = response.post;
  const currentPosition = position?.position;
  const previewPosition = isSimulation ? response.postPosition : null;

  const metrics: PrePostMetric[] = [
    {
      label: "Collateral · quote",
      pre: Number(toBigInt(pre.collateralQuoteLots)),
      post: Number(toBigInt(post.collateralQuoteLots)),
      format: (value) => formatQuoteLots(value, decimals),
      group: "quote",
    },
    {
      label: "Free collateral · quote",
      pre: Number(toBigInt(pre.freeCollateralQuoteLots)),
      post: Number(toBigInt(post.freeCollateralQuoteLots)),
      format: (value) => formatQuoteLots(value, decimals),
      group: "quote",
    },
    {
      label: "Initial margin · quote",
      pre: Number(toBigInt(pre.initialMarginQuoteLots)),
      post: Number(toBigInt(post.initialMarginQuoteLots)),
      format: (value) => formatQuoteLots(value, decimals),
      group: "quote",
    },
    {
      label: "Maintenance margin · quote",
      pre: Number(toBigInt(pre.maintenanceMarginQuoteLots)),
      post: Number(toBigInt(post.maintenanceMarginQuoteLots)),
      format: (value) => formatQuoteLots(value, decimals),
      group: "quote",
    },
  ];

  if (isSimulation && currentPosition) {
    metrics.push({
      label: "Position · base lots",
      pre: Number(toBigInt(currentPosition.baseLots)),
      post: previewPosition ? Number(toBigInt(previewPosition.baseLots)) : null,
      format: (value) => formatBaseLots(value),
      group: "position",
    });
  }

  const marginFinalVerified = response.state.marginUnchanged;
  const postKind = isSimulation
    ? "preview"
    : response.accepted
      ? "committed"
      : "attempted";

  return (
    <section className="panel" aria-labelledby="boundary-heading">
      <div className="sr-only" id="boundary-heading">
        PRE and POST state comparison
      </div>
      <StateBoundary
        metrics={metrics}
        postKind={postKind}
        finalVerified={postKind === "attempted" && marginFinalVerified}
        refusal={postKind === "attempted" ? response.refusal : null}
      />
      <div className="border-t border-line px-4 py-2.5">
        <p className="text-[10.5px] leading-4 text-faint">
          {postKind === "preview"
            ? "PRE is the account before the request. Preview values are returned by the read-only path and are not committed account state."
            : postKind === "committed"
              ? "PRE is the account before the request. Committed values are returned by the actual put transaction; position is refetched separately."
              : "PRE is the account before the request. Attempted values are returned before the rejection; they are not account state. The rollback proof below compares the actual bytes and Hawkeye views."}
        </p>
        <p className="mt-1.5 text-[10.5px] leading-4 text-faint">
          The sandbox API exposes no order-book depth and no liquidation reference, so neither is
          drawn. Account equity is not exposed either.
        </p>
      </div>
    </section>
  );
}
