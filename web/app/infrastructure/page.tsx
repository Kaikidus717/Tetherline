"use client";

import { RefreshCw } from "lucide-react";

import { ArtifactProvenance } from "@/components/infrastructure/artifact-provenance";
import { EnvironmentDisclosure } from "@/components/infrastructure/environment-disclosure";
import { SandboxHealth } from "@/components/infrastructure/sandbox-health";
import { ProgramInformation, TestEvidence } from "@/components/infrastructure/test-evidence";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { useHealthQuery } from "@/hooks/use-sandbox-queries";

export default function InfrastructurePage() {
  const health = useHealthQuery();

  return (
    <div className="space-y-4">
      <PageHeader
        title="System"
        subtitle="Service health, program versions and file integrity."
        actions={
          <Button variant="secondary" onClick={() => health.refetch()} loading={health.isFetching}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh health
          </Button>
        }
      />

      {health.isError ? (
        <ErrorState
          title="Sandbox health unavailable"
          message="The Next server could not reach the Rust sandbox. It may be starting; readiness checks retry automatically, and the System page refreshes on open."
        />
      ) : null}

      <SandboxHealth
        health={health.data}
        loading={health.isLoading}
        error={health.isError}
      />

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <ProgramInformation health={health.data} />
        <TestEvidence />
      </div>

      <ArtifactProvenance health={health.data} />

      <EnvironmentDisclosure />
    </div>
  );
}
