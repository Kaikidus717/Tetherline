import { CodeValue } from "@/components/shared/code-value";
import type { ExecutionEvidence } from "@/hooks/use-execution";
import type { PositionResponse, SessionInfo } from "@/lib/api";
import {
  formatBaseLots,
  formatInteger,
  formatQuoteLots,
  formatQuoteLotsSigned,
} from "@/lib/format";

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[9.5px] text-faint">{label}</dt>
      <dd className="mono mt-0.5 break-all text-[11px] text-ink">{value}</dd>
    </div>
  );
}

export function EvidenceReceipt({
  evidence,
  session,
  position,
}: {
  evidence: ExecutionEvidence;
  session: SessionInfo | null;
  position: PositionResponse | undefined;
}) {
  const { response, mode } = evidence;
  const isSimulation = mode === "simulate";
  const decimals = session?.market.quoteDecimals ?? 0;

  return (
    <div className="grid border-t border-line md:grid-cols-2 md:divide-x md:divide-line">
      <div className="px-4 py-3">
        <h3 className="text-[10px] font-medium text-faint">Order</h3>
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2.5">
          <Field
            label="Side"
            value={response.order.side === "bid" ? "Buy / Long" : "Sell / Short"}
          />
          <Field label="Size" value={`${formatInteger(response.order.numBaseLots)} lots`} />
          <Field label="Price" value={`${formatInteger(response.order.priceInTicks)} ticks`} />
          <Field
            label="Mode"
            value={response.execution.simulated ? "Read-only simulation" : "Committing request"}
          />
          <Field
            label="Compute"
            value={response.execution.computeUnits ? `${response.execution.computeUnits} CU` : "—"}
          />
          <Field label="Session" value="Local LiteSVM" />
        </dl>
      </div>

      <div className="border-t border-line px-4 py-3 md:border-t-0">
        <h3 className="text-[10px] font-medium text-faint">
          Resulting state ·{" "}
          {isSimulation ? "preview" : response.accepted ? "committed" : "after rejection"}
        </h3>
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2.5">
          <Field
            label="Free collateral"
            value={formatQuoteLots(response.post.freeCollateralQuoteLots, decimals)}
          />
          <Field
            label="Maintenance"
            value={formatQuoteLots(response.post.maintenanceMarginQuoteLots, decimals)}
          />
          <Field
            label={isSimulation ? "Position · preview" : "Position · current read"}
            value={
              isSimulation
                ? response.postPosition
                  ? formatBaseLots(response.postPosition.baseLots)
                  : "—"
                : position?.position
                  ? formatBaseLots(position.position.baseLots)
                  : "Unavailable"
            }
          />
          <Field
            label="Unrealized PnL"
            value={formatQuoteLotsSigned(
              response.post.discountedUnrealizedPnlQuoteLots,
              decimals,
            )}
          />
          <Field
            label="Orders used"
            value={`${formatInteger(response.state.ordersUsedBefore)} → ${formatInteger(
              response.state.ordersUsedAfter,
            )}`}
          />
          <Field
            label="Last order slot"
            value={`${formatInteger(response.state.lastOrderSlotBefore)} → ${formatInteger(
              response.state.lastOrderSlotAfter,
            )}`}
          />
        </dl>
      </div>

      <div className="border-t border-line px-4 py-3">
        <h3 className="text-[10px] font-medium text-faint">Fill</h3>
        {response.fill ? (
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2.5">
            <Field label="Filled size" value={`${formatInteger(response.fill.size)} lots`} />
            <Field label="Fill price" value={`${formatInteger(response.fill.price)} ticks`} />
            <Field label="Base out" value={formatInteger(response.fill.baseOut)} />
            <Field label="Quote in" value={formatInteger(response.fill.quoteIn)} />
            <Field label="Collateral drop" value={formatInteger(response.fill.drop)} />
            <Field label="Risk reducing" value={response.fill.riskReducing ? "Yes" : "No"} />
          </dl>
        ) : (
          <p className="mt-2 text-[11px] text-muted">
            No fill returned. {response.accepted ? "" : "The refusal occurred without a committed fill."}
          </p>
        )}
      </div>

      <div className="border-t border-line px-4 py-3">
        <h3 className="text-[10px] font-medium text-faint">Signature</h3>
        <div className="mt-2">
          {response.execution.signature ? (
            <CodeValue
              value={response.execution.signature}
              label="Copy execution signature"
              className="items-start"
            />
          ) : (
            <span className="text-[11px] text-muted">No signature returned</span>
          )}
        </div>
        <p className="mt-2 text-[10px] leading-4 text-faint">
          {isSimulation
            ? "Signature returned by the read-only execution path."
            : "LiteSVM transaction signature for the committing path."}
        </p>
      </div>
    </div>
  );
}
