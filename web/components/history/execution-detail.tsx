import { CodeValue } from "@/components/shared/code-value";
import { OutcomeBadge } from "@/components/shared/outcome-badge";
import { Timestamp } from "@/components/shared/timestamp";
import { RevertReasonPanel } from "@/components/execution/revert-reason";
import { RollbackVerification } from "@/components/execution/rollback-verification";
import { CommittedTransition } from "@/components/execution/committed-transition";
import type { ExecutionRecord } from "@/lib/stores/history-store";
import { formatInteger, formatQuoteLots, formatQuoteLotsSigned } from "@/lib/format";

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[9.5px] text-faint">{label}</dt>
      <dd className="mono mt-0.5 break-all text-[11px] text-ink">{value}</dd>
    </div>
  );
}

export function ExecutionDetail({ record }: { record: ExecutionRecord }) {
  const { response, request, quoteDecimals } = record;
  const accepted = response.accepted;
  const isSimulation = record.mode === "simulate";

  return (
    <section className="panel" aria-labelledby="detail-heading">
      <div className="panel-header">
        <div>
          <h2 id="detail-heading" className="panel-title">
            Execution detail
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Timestamp milliseconds={record.timestamp} />
            <span className="mono text-[10px] text-muted">{record.sessionLabel}</span>
            <span
              className={
                record.preset === "risk_breach"
                  ? "text-[10px] text-danger"
                  : "text-[10px] text-accent"
              }
            >
              {record.preset === "risk_breach" ? "Risk breach" : "Normal"}
            </span>
          </div>
        </div>
        <OutcomeBadge outcome={record.outcome} />
      </div>

      <div className="space-y-3 p-4">
        <p className="text-[10px] leading-4 text-faint">
          In-memory browser record. It is not server-persisted audit data and is lost on reload.
        </p>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-line pt-3">
          <Field label="Market" value={`${record.symbol}-PERP`} />
          <Field label="Side" value={request.side === "bid" ? "Buy / Long" : "Sell / Short"} />
          <Field label="Size" value={`${formatInteger(request.numBaseLots)} lots`} />
          <Field label="Price" value={`${formatInteger(request.priceInTicks)} ticks`} />
          <Field label="Match limit" value={String(request.matchLimit ?? 0)} />
          <Field label="Min fill" value={`${request.minBaseLotsToFill ?? 0} lots`} />
          <Field
            label="Compute"
            value={response.execution.computeUnits ? `${response.execution.computeUnits} CU` : "—"}
          />
          <Field label="Mode" value={response.execution.simulated ? "Simulated" : "Committing"} />
          <Field label="Paused after" value={response.state.paused ? "Yes" : "No"} />
        </dl>

        <div className="border-t border-line pt-3">
          <div className="text-[9.5px] text-faint">Signature</div>
          <div className="mt-1">
            {response.execution.signature ? (
              <CodeValue value={response.execution.signature} label="Copy signature" />
            ) : (
              <span className="text-[11px] text-muted">No signature returned</span>
            )}
          </div>
        </div>

        <div className="border-t border-line pt-3">
          <div className="text-[9.5px] text-faint">PRE / POST margin · quote</div>
          <table className="ledger-table mt-1">
            <thead>
              <tr>
                <th className="px-0">Metric</th>
                <th className="px-0 text-right">Pre</th>
                <th className="px-0 text-right">{isSimulation ? "Preview" : "Post"}</th>
              </tr>
            </thead>
            <tbody>
              <Compare label="Collateral" pre={response.pre.collateralQuoteLots} post={response.post.collateralQuoteLots} decimals={quoteDecimals} />
              <Compare label="Free" pre={response.pre.freeCollateralQuoteLots} post={response.post.freeCollateralQuoteLots} decimals={quoteDecimals} />
              <Compare label="Maintenance" pre={response.pre.maintenanceMarginQuoteLots} post={response.post.maintenanceMarginQuoteLots} decimals={quoteDecimals} />
              <Compare label="Initial margin" pre={response.pre.initialMarginQuoteLots} post={response.post.initialMarginQuoteLots} decimals={quoteDecimals} />
              <tr>
                <td className="px-0 text-muted">Unrealized PnL</td>
                <td className="mono px-0 text-right text-ink">
                  {formatQuoteLotsSigned(response.pre.discountedUnrealizedPnlQuoteLots, quoteDecimals)}
                </td>
                <td className="mono px-0 text-right text-ink">
                  {formatQuoteLotsSigned(response.post.discountedUnrealizedPnlQuoteLots, quoteDecimals)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {isSimulation ? (
          <RollbackVerification state={response.state} mode="simulation" />
        ) : accepted ? (
          <CommittedTransition state={response.state} position={undefined} showPosition={false} />
        ) : (
          <RollbackVerification state={response.state} mode="place" />
        )}

        {response.refusal ? <RevertReasonPanel response={response} /> : null}
      </div>
    </section>
  );
}

function Compare({
  label,
  pre,
  post,
  decimals,
}: {
  label: string;
  pre: string;
  post: string;
  decimals: number;
}) {
  return (
    <tr>
      <td className="px-0 text-muted">{label}</td>
      <td className="mono px-0 text-right text-ink">{formatQuoteLots(pre, decimals)}</td>
      <td className="mono px-0 text-right text-ink">{formatQuoteLots(post, decimals)}</td>
    </tr>
  );
}
