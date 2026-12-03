import { CodeValue } from "@/components/shared/code-value";
import type { Health } from "@/lib/api";
import { cn } from "@/lib/utils";

export function ArtifactProvenance({ health }: { health: Health | undefined }) {
  return (
    <section className="panel" aria-labelledby="artifacts-heading">
      <div className="panel-header">
        <div>
          <h2 id="artifacts-heading" className="panel-title">
            Artifact provenance
          </h2>
          <p className="mt-0.5 text-[10.5px] text-faint">
            Local LiteSVM binaries and their pinned SHA-256 values
          </p>
        </div>
        {health ? (
          <span
            className={
              health.artifacts.every((artifact) => artifact.matchesExpected)
                ? "text-[10px] text-accent"
                : "text-[10px] text-danger"
            }
          >
            {health.artifacts.every((artifact) => artifact.matchesExpected)
              ? "Integrity verified"
              : "Integrity mismatch"}
          </span>
        ) : null}
      </div>

      <p className="border-b border-line px-4 py-2.5 text-[10.5px] leading-4 text-faint">
        A matching hash proves the local file equals the pinned expected value. It is not a live
        deployment claim and not an independent security audit.
      </p>

      {!health ? (
        <p className="px-4 py-6 text-[12px] text-muted">
          Artifacts unavailable while health is offline.
        </p>
      ) : (
        <>
          <p className="px-4 pt-2 text-[10px] text-faint sm:hidden">
            Scroll horizontally for SHA-256, bytes and integrity.
          </p>
          <div className="overflow-x-auto">
          <table className="ledger-table min-w-[980px]">
            <thead>
              <tr>
                <th>Artifact</th>
                <th>Program ID</th>
                <th>SHA-256</th>
                <th className="text-right">Bytes</th>
                <th>Integrity</th>
              </tr>
            </thead>
            <tbody>
              {health.artifacts.map((artifact) => (
                <tr key={artifact.name}>
                  <td>
                    <div className="text-[12px] font-medium text-ink">{artifact.name}</div>
                    <div className="mono mt-0.5 text-[9.5px] text-faint">{artifact.file}</div>
                  </td>
                  <td>
                    <CodeValue
                      value={artifact.programId}
                      truncate
                      label={`Copy ${artifact.name} program id`}
                    />
                  </td>
                  <td>
                    <div className="max-w-[420px]">
                      <CodeValue
                        value={artifact.sha256}
                        label={`Copy ${artifact.name} sha256`}
                        className="items-start"
                      />
                      <div className="mono mt-0.5 break-all text-[9px] text-faint">
                        expected {artifact.expectedSha256}
                      </div>
                    </div>
                  </td>
                  <td className="mono text-right text-muted">
                    {artifact.bytes.toLocaleString("en-US")}
                  </td>
                  <td>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 text-[10.5px]",
                        artifact.matchesExpected ? "text-accent" : "text-danger",
                      )}
                    >
                      <span
                        className={cn(
                          "h-1.5 w-1.5",
                          artifact.matchesExpected ? "bg-accent" : "bg-danger",
                        )}
                        aria-hidden="true"
                      />
                      {artifact.matchesExpected ? "Match" : "Mismatch"}
                    </span>
                  </td>
                </tr>
              ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
