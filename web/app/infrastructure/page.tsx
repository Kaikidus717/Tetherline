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
        title="Infrastructure"
        subtitle="Sandbox health, artifact provenance, program identifiers and the exact execution environment. Hashes prove local file integrity; they are not a deployment or audit claim."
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
          message="The Next server could not reach the Rust sandbox. Confirm it is running on the configured SANDBOX_API_URL."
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
