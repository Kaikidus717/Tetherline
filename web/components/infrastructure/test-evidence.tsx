import type { Health } from "@/lib/api";

const evidence = [
  { name: "Sandbox API tests", count: 13 },
  { name: "Sandbox library tests", count: 1 },
  { name: "LiteSVM backend tests", count: 14 },
  { name: "TypeScript SDK tests", count: 22 },
  { name: "MCP tests", count: 8 },
];

const total = evidence.reduce((sum, item) => sum + item.count, 0);
const max = Math.max(...evidence.map((item) => item.count));

export function TestEvidence() {
  return (
    <section className="panel" aria-labelledby="tests-heading">
      <div className="panel-header">
        <div>
          <h2 id="tests-heading" className="panel-title">
            Test evidence
          </h2>
          <p className="mt-0.5 text-[10.5px] text-faint">
            Static reported evidence · 2026-12-03
          </p>
        </div>
        <span className="text-[10px] text-muted">Not a live CI feed</span>
      </div>

      <div className="px-4 py-3">
        <div className="space-y-2">
          {evidence.map((item) => (
            <div key={item.name} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
              <span className="text-[11px] text-muted">{item.name}</span>
              <span className="mono text-right text-[11px] text-ink">{item.count}</span>
              <div className="col-span-2 h-1 bg-raised" aria-hidden="true">
                <div
                  className="h-full bg-accent/70"
                  style={{ width: `${(item.count / max) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-baseline justify-between border-t border-line pt-2">
          <span className="text-[10px] text-faint">Reported total</span>
          <span className="mono text-[16px] text-ink">{total}</span>
        </div>
        <p className="mt-2 text-[10px] leading-4 text-faint">
          Counts are copied from the dated test audit. They are not polled from a CI system and
          do not measure the current running sandbox.
        </p>
      </div>
    </section>
  );
}

export function ProgramInformation({ health }: { health: Health | undefined }) {
  const tetherline = health?.artifacts.find((artifact) => artifact.name === "TETHERLINE");
  return (
    <section className="panel" aria-labelledby="program-heading">
      <div className="panel-header">
        <h2 id="program-heading" className="panel-title">
          Program information
        </h2>
        <span className="marker text-solana">SOLANA</span>
      </div>
      <dl className="divide-y divide-line px-4 py-2">
        <div className="flex items-baseline justify-between gap-3 py-2">
          <dt className="text-[11px] text-muted">TETHERLINE program ID</dt>
          <dd className="mono break-all text-right text-[10.5px] text-ink">
            {tetherline?.programId ?? "Unavailable"}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 py-2">
          <dt className="text-[11px] text-muted">Artifact</dt>
          <dd className="mono text-right text-[10.5px] text-ink">
            {tetherline?.file ?? "Unavailable"}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 py-2">
          <dt className="text-[11px] text-muted">Loaded bytes</dt>
          <dd className="mono text-right text-[10.5px] text-ink">
            {tetherline?.bytes.toLocaleString("en-US") ?? "—"}
          </dd>
        </div>
        <div className="py-2">
          <dt className="text-[11px] text-muted">Artifact SHA-256</dt>
          <dd className="mono mt-0.5 break-all text-[10px] text-ink">
            {tetherline?.sha256 ?? "Unavailable"}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 py-2">
          <dt className="text-[11px] text-muted">Integrity</dt>
          <dd
            className={
              tetherline?.matchesExpected
                ? "text-[10.5px] text-accent"
                : "text-[10.5px] text-danger"
            }
          >
            {tetherline
              ? tetherline.matchesExpected
                ? "Pinned hash match"
                : "Hash mismatch"
              : "Unavailable"}
          </dd>
        </div>
      </dl>
      <div className="border-t border-line px-4 py-2.5 text-[10.5px] leading-4 text-faint">
        Phoenix Eternal, Ember and Hawkeye are local mainnet-cached artifacts loaded into
        LiteSVM. They are not canonical Devnet accounts. Source of truth:{" "}
        <span className="mono text-muted">docs/SANDBOX.md</span>.
      </div>
    </section>
  );
}
