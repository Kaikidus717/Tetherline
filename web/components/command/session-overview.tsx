import Link from "next/link";

import type {
  LimitsResponse,
  MarginResponse,
  PositionResponse,
  SessionInfo,
} from "@/lib/api";

import { AccountPosture } from "./account-posture";
import { Attention } from "./attention";
import { ExecutionTape } from "./execution-tape";
import { MandateEnvelope } from "./mandate-envelope";
import { MarginPanel } from "./margin-panel";
import { RiskField } from "./risk-field";

export function SessionOverview({
  session,
  label,
  limits,
  margin,
  position,
}: {
  session: SessionInfo;
  label: string | null;
  limits: LimitsResponse | undefined;
  margin: MarginResponse | undefined;
  position: PositionResponse | undefined;
}) {
  return (
    <>
      <div className="grid items-start gap-4 xl:grid-cols-12">
        <section className="panel xl:col-span-8" aria-labelledby="risk-posture-heading">
          <div className="panel-header">
            <div>
              <h2 id="risk-posture-heading" className="panel-title">
                Risk posture
              </h2>
              <p className="mt-0.5 text-[10.5px] text-faint">
                Current sandbox account readings, then the configured constraints closest to
                their limits
              </p>
            </div>
            <Link
              href="/risk"
              className="shrink-0 whitespace-nowrap text-[10.5px] text-muted hover:text-ink"
            >
              All constraints
            </Link>
          </div>
          <AccountPosture session={session} margin={margin} position={position} />
          <div className="border-t border-line">
            <div className="px-4 pb-0 pt-3">
              <h3 className="text-[11.5px] font-medium text-ink">Constraint overview</h3>
              <p className="mt-0.5 text-[10px] text-faint">
                Selective overview; per-order caps and permission flags are on Risk &amp;
                Mandates.
              </p>
            </div>
            <RiskField
              session={session}
              limits={limits}
              margin={margin}
              position={position}
            />
          </div>
        </section>

        <div className="min-w-0 xl:col-span-4">
          <section aria-labelledby="alerts-heading" className="border-b border-line pb-2">
            <div className="flex items-baseline justify-between gap-2 px-4 pt-1">
              <h2 id="alerts-heading" className="text-[12px] font-semibold text-ink">
                Alerts
              </h2>
              <span className="text-[10px] text-faint">Current reading</span>
            </div>
            <Attention session={session} limits={limits} margin={margin} />
          </section>

          <section aria-labelledby="authority-envelope-heading" className="pt-3">
            <div className="flex items-baseline justify-between gap-2 px-4">
              <h2
                id="authority-envelope-heading"
                className="text-[12px] font-semibold text-ink"
              >
                Authority envelope
              </h2>
              <span className="text-[10px] text-faint">{label ?? "Session"}</span>
            </div>
            <MandateEnvelope session={session} limits={limits} />
          </section>

          <section aria-labelledby="margin-heading" className="mt-3 border-t border-line pt-3">
            <div className="flex items-baseline justify-between gap-2 px-4">
              <div>
                <h2 id="margin-heading" className="text-[12px] font-semibold text-ink">
                  Margin observations
                </h2>
                <p className="mt-0.5 text-[10px] text-faint">
                  Genuine reads from this local session
                </p>
              </div>
              <span className="text-[9.5px] text-faint">not historical</span>
            </div>
            <MarginPanel session={session} margin={margin} />
          </section>
        </div>
      </div>

      <section className="panel min-w-0" aria-labelledby="activity-heading">
        <div className="panel-header">
          <div>
            <h2 id="activity-heading" className="panel-title">
              Recent execution activity
            </h2>
            <p className="mt-0.5 text-[10.5px] text-faint">
              In-memory records from this browser session; lost on reload
            </p>
          </div>
          <Link href="/history" className="text-[10.5px] text-muted hover:text-ink">
            Full session audit
          </Link>
        </div>
        <ExecutionTape />
      </section>
    </>
  );
}
