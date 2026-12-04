import { Skeleton } from "@/components/ui/skeleton";
import { StatusIndicator } from "@/components/shared/status-indicator";
import type { Health } from "@/lib/api";
import { cn } from "@/lib/utils";

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 px-4 py-3">
      <div className="text-[9.5px] text-faint">{label}</div>
      <div className="mono mt-1 truncate text-[11.5px] text-ink">{value}</div>
    </div>
  );
}

export function SandboxHealth({
  health,
  loading,
  error,
}: {
  health: Health | undefined;
  loading: boolean;
  error: boolean;
}) {
  const allMatch = health?.artifacts.every((artifact) => artifact.matchesExpected) ?? false;

  return (
    <section className="panel" aria-labelledby="health-heading">
      <div className="panel-header">
        <div>
          <h2 id="health-heading" className="panel-title">
            Sandbox health
          </h2>
          <p className="mt-0.5 text-[10.5px] text-faint">
            Live response from the Rust sandbox; refreshed on page open
          </p>
        </div>
        {loading ? (
          <Skeleton className="h-4 w-20" />
        ) : error || !health ? (
          <StatusIndicator label="Offline" tone="danger" live />
        ) : (
          <StatusIndicator
            label={health.ok ? "Online" : "Unhealthy"}
            tone={health.ok ? "success" : "danger"}
            live
          />
        )}
      </div>

      {loading ? (
        <div className="space-y-2 p-4">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-2/3" />
          <p className="text-[11px] text-muted">Reading sandbox health…</p>
        </div>
      ) : error || !health ? (
        <p className="px-4 py-6 text-[12px] leading-5 text-danger">
          Health data is unavailable. Confirm the sandbox is running on the configured
          SANDBOX_API_URL. No values are inferred while offline.
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 divide-x divide-y divide-line border-b border-line sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
            <Info label="Service" value={health.service} />
            <Info label="Sessions" value={`${health.sessions} / ${health.maxSessions}`} />
            <Info label="Sandbox version" value={health.versions.sandbox} />
            <Info label="LiteSVM" value={health.versions.litesvm} />
            <Info label="Phoenix Rise" value={health.versions.phoenixRise} />
            <Info label="Fixture" value={health.fixture.name} />
          </dl>

          <div className="px-4 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-[11px] font-medium text-ink">Artifact integrity chain</h3>
              <span className={allMatch ? "text-[10px] text-accent" : "text-[10px] text-danger"}>
                {allMatch ? "All four SHA-256 values match" : "One or more hashes do not match"}
              </span>
            </div>
            <div className="relative mt-3">
              <div
                className={cn(
                  "absolute left-3 right-3 top-2 h-px",
                  allMatch ? "bg-accent/40" : "bg-danger/40",
                )}
                aria-hidden="true"
              />
              <ol className="relative grid grid-cols-2 gap-3 sm:grid-cols-4">
                {health.artifacts.map((artifact) => (
                  <li key={artifact.name} className="min-w-0">
                    <span
                      className={cn(
                        "relative z-10 block h-[5px] w-[5px]",
                        artifact.matchesExpected ? "bg-accent" : "bg-danger",
                      )}
                      aria-hidden="true"
                    />
                    <div className="mt-2 text-[11px] font-medium text-ink">{artifact.name}</div>
                    <div className="mono mt-0.5 truncate text-[9.5px] text-faint" title={artifact.sha256}>
                      {artifact.sha256.slice(0, 16)}…
                    </div>
                    <div
                      className={cn(
                        "mt-1 text-[9.5px]",
                        artifact.matchesExpected ? "text-accent" : "text-danger",
                      )}
                    >
                      {artifact.matchesExpected ? "Pinned hash match" : "Mismatch"}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <div className="border-t border-line px-4 py-2.5">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[10.5px] text-muted">
              <span className="text-faint">Fixture source</span>
              <span className="mono break-all text-ink">{health.fixture.source}</span>
            </div>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-faint">
              <span className="mono">commit {health.fixture.commit}</span>
              <span className="mono break-all">sha256 {health.fixture.sha256}</span>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
