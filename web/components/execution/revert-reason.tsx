import type { OrderResponse } from "@/lib/api";

export function RevertReasonPanel({
  response,
}: {
  response: Pick<OrderResponse, "refusal" | "logs">;
}) {
  if (!response.refusal) {
    return (
      <section className="border border-line bg-raised/40 px-4 py-3">
        <h3 className="text-[11px] font-medium text-ink">Revert reason decoder</h3>
        <p className="mt-1 text-[11px] text-muted">
          No refusal payload was returned for this response.
        </p>
      </section>
    );
  }

  const refusal = response.refusal;

  return (
    <section className="border border-danger/30 border-l-2 border-l-danger bg-danger/[0.04]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-danger/20 px-4 py-2">
        <h3 className="text-[11px] font-medium text-danger">Revert reason decoder</h3>
        <span className="mono text-[10px] font-medium text-danger">{refusal.name}</span>
      </div>
      <div className="grid gap-3 px-4 py-3 sm:grid-cols-3">
        <Field label="Rule" value={refusal.rule ?? "—"} />
        <Field label="Custom code" value={refusal.code === null ? "—" : String(refusal.code)} />
        <Field
          label="Actual / limit (raw)"
          value={`${refusal.actual ?? "—"} / ${refusal.limit ?? "—"}`}
        />
      </div>
      <p className="border-t border-danger/20 px-4 py-2 text-[12px] leading-5 text-ink">
        {refusal.message}
      </p>
      <p className="px-4 pb-3 text-[11px] leading-5 text-muted">{refusal.suggestion}</p>
      <details className="border-t border-danger/20">
        <summary className="cursor-pointer px-4 py-2 text-[10px] text-muted hover:text-ink">
          Raw program logs · {response.logs.length} lines
        </summary>
        <pre className="mono max-h-64 overflow-auto border-t border-line p-3 text-[10px] leading-4 text-muted">
          {response.logs.join("\n")}
        </pre>
      </details>
    </section>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[9.5px] text-faint">{label}</div>
      <div className="mono mt-0.5 break-all text-[11px] text-ink">{value}</div>
    </div>
  );
}
