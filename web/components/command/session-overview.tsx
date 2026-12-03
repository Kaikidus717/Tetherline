import Link from "next/link";
import { ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import type {
  Health,
  LimitsResponse,
  MarginResponse,
  PositionResponse,
  SessionInfo,
} from "@/lib/api";

import { Attention } from "./attention";
import { AuthoritySummary } from "./authority-summary";
import { MarginPanel } from "./margin-panel";
import { MetricRibbon } from "./metric-ribbon";
import { RiskField } from "./risk-field";

export function SessionOverview({
  session,
  label,
  limits,
  margin,
  position,
  health,
  busy,
  onPause,
  onResume,
}: {
  session: SessionInfo;
  label: string | null;
  limits: LimitsResponse | undefined;
  margin: MarginResponse | undefined;
  position: PositionResponse | undefined;
  health: Health | undefined;
  busy: boolean;
  onPause: () => void;
  onResume: () => void;
}) {
  return (
    <>
      <MetricRibbon session={session} margin={margin} position={position} />
      <p className="text-[10.5px] leading-4 text-faint">
        Account equity and portfolio performance are not exposed by the sandbox, so they are
        not shown. Balances are quote lots scaled by the market&apos;s quote decimals.
      </p>

      <div className="grid items-start gap-4 xl:grid-cols-12">
        <section className="panel xl:col-span-8" aria-labelledby="risk-field-heading">
          <div className="panel-header">
            <div>
              <h2 id="risk-field-heading" className="panel-title">
                Risk field
              </h2>
              <p className="mt-0.5 text-[10.5px] text-faint">
                Mandate constraints against current Hawkeye readings
              </p>
            </div>
            <ShieldCheck className="h-4 w-4 text-faint" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <RiskField session={session} limits={limits} margin={margin} position={position} />
        </section>

        <section className="panel xl:col-span-4" aria-labelledby="authority-heading">
          <div className="panel-header">
            <h2 id="authority-heading" className="panel-title">
              Delegated authority
            </h2>
            <Link href="/risk" className="text-[10.5px] text-muted hover:text-ink">
              All constraints
            </Link>
          </div>
          <AuthoritySummary
            session={session}
            limits={limits}
            label={label}
            busy={busy}
            onPause={onPause}
            onResume={onResume}
          />
        </section>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-12">
        <section className="panel xl:col-span-7" aria-labelledby="margin-heading">
          <div className="panel-header">
            <div>
              <h2 id="margin-heading" className="panel-title">
                Margin observations
              </h2>
              <p className="mt-0.5 text-[10.5px] text-faint">
                Collected from real reads during this local session
              </p>
            </div>
            <span className="mono text-[10px] text-faint">not historical PnL</span>
          </div>
          <MarginPanel session={session} margin={margin} />
        </section>

        <section className="panel xl:col-span-5" aria-labelledby="attention-heading">
          <div className="panel-header">
            <h2 id="attention-heading" className="panel-title">
              Alerts and environment
            </h2>
          </div>
          <Attention health={health} session={session} limits={limits} margin={margin} />
        </section>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="secondary" size="sm">
          <Link href="/risk">Inspect mandate constraints</Link>
        </Button>
        <Button asChild variant="ghost" size="sm">
          <Link href="/history">Open session audit</Link>
        </Button>
      </div>
    </>
  );
}
