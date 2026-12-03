import Link from "next/link";

import type { Health } from "@/lib/api";

export function ReadinessPanel({
  health,
  loading,
}: {
  health: Health | undefined;
  loading: boolean;
}) {
  return (
    <section className="panel" aria-labelledby="readiness-heading">
      <div className="panel-header">
        <h2 id="readiness-heading" className="panel-title">
          Environment readiness
        </h2>
        {health ? (
          <span className="text-[10px] text-accent">
            {health.artifacts.every((artifact) => artifact.matchesExpected)
              ? "All hashes match"
              : "Hash mismatch"}
          </span>
        ) : null}
      </div>

      {health ? (
        <div className="px-4 py-3">
          <dl className="divide-y divide-line">
            {[
              ["Service", health.service],
              ["Sandbox", health.versions.sandbox],
              ["LiteSVM", health.versions.litesvm],
              ["Phoenix Rise", health.versions.phoenixRise],
              ["Sessions", `${health.sessions} / ${health.maxSessions}`],
              ["Fixture", health.fixture.name],
            ].map(([name, value]) => (
              <div key={name} className="flex items-baseline justify-between gap-3 py-2">
                <dt className="text-[11px] text-muted">{name}</dt>
                <dd className="mono text-right text-[11px] text-ink">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-3 border-t border-line pt-3">
            <div className="text-[10px] text-faint">Artifact integrity</div>
            <ul className="mt-1.5 space-y-1.5">
              {health.artifacts.map((artifact) => (
                <li key={artifact.name} className="flex items-center justify-between gap-3">
                  <span className="text-[11px] text-muted">{artifact.name}</span>
                  <span
                    className={
                      artifact.matchesExpected
                        ? "text-[10.5px] text-accent"
                        : "text-[10.5px] text-danger"
                    }
                  >
                    {artifact.matchesExpected ? "SHA-256 match" : "SHA-256 mismatch"}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <Link
            href="/infrastructure"
            className="mt-3 inline-flex text-[10.5px] text-muted hover:text-ink"
          >
            Inspect artifact provenance
          </Link>
        </div>
      ) : (
        <div className="px-4 py-6 text-[12px] leading-5 text-muted">
          {loading
            ? "Reading sandbox health…"
            : "Health data is unavailable. Start the sandbox service and retry."}
        </div>
      )}
    </section>
  );
}
