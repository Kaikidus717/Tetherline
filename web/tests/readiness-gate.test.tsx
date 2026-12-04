import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ConnectPanel } from "@/components/command/connect-panel";
import { TerminalEmpty } from "@/components/execution/terminal-empty";
import { zHealth } from "@/lib/api/schemas";

const validHealth = {
  ok: true,
  executionReady: true,
  service: "tetherline-sandbox",
  execution: {
    mode: "litesvm",
    live: false,
    outcome: "read",
    simulated: false,
    committed: false,
    signature: null,
    computeUnits: null,
  },
  versions: {
    solanaCli: "4.3.0",
    cargoBuildSbf: "4.4.0",
    rustc: "1.100.0",
    cargo: "1.100.0",
    phoenixRise: "0.14.0",
    litesvm: "0.16.0",
    sandbox: "0.1.0",
  },
  fixture: { name: "default-localnet.json", source: "fixture", commit: "930d600", sha256: "00" },
  artifacts: [],
  sessions: 0,
  maxSessions: 8,
};

describe("health readiness schema", () => {
  it("accepts a response with executionReady true", () => {
    expect(zHealth.safeParse(validHealth).success).toBe(true);
  });

  it("accepts executionReady false (the gate, not the schema, blocks actions)", () => {
    expect(zHealth.safeParse({ ...validHealth, executionReady: false }).success).toBe(true);
  });

  it("fails closed when executionReady is missing", () => {
    const { executionReady: _ignored, ...withoutFlag } = validHealth;
    expect(zHealth.safeParse(withoutFlag).success).toBe(false);
  });

  it("fails closed on a malformed readiness value", () => {
    expect(zHealth.safeParse({ ...validHealth, executionReady: "yes" }).success).toBe(false);
  });
});

describe("session creation is disabled unless readiness is confirmed", () => {
  it("disables both TerminalEmpty buttons when blocked", () => {
    render(
      <TerminalEmpty preset="default" pending={false} disabled onStart={() => {}} />,
    );
    expect(screen.getByRole("button", { name: "Start simulation" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /preset/i })).toBeDisabled();
  });

  it("enables the primary button for a ready sandbox", () => {
    render(
      <TerminalEmpty preset="default" pending={false} disabled={false} onStart={() => {}} />,
    );
    expect(screen.getByRole("button", { name: "Start simulation" })).toBeEnabled();
  });

  it("disables ConnectPanel session creation when blocked", () => {
    render(<ConnectPanel onStart={() => {}} pending={false} disabled />);
    expect(screen.getByRole("button", { name: "Start simulation" })).toBeDisabled();
  });
});
