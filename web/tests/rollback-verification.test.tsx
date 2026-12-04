import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { RollbackVerification } from "@/components/execution/rollback-verification";
import type { StateComparison } from "@/lib/api";

const unchangedState: StateComparison = {
  traderBytesUnchanged: true,
  mandateBytesUnchanged: true,
  positionUnchanged: true,
  marginUnchanged: true,
  mandateCountersUnchanged: true,
  ordersUsedBefore: "0",
  ordersUsedAfter: "0",
  lastOrderSlotBefore: "0",
  lastOrderSlotAfter: "0",
  paused: false,
};

describe("rollback verification", () => {
  it("shows atomic rollback only when every actual before/after check is unchanged", () => {
    render(<RollbackVerification state={unchangedState} mode="place" />);
    expect(screen.getByText("Atomic rollback verified")).toBeInTheDocument();
    expect(screen.getByText("Trader account bytes")).toBeInTheDocument();
    expect(screen.getByText("Orders used")).toBeInTheDocument();
  });

  it("does not claim rollback when the sandbox reports a changed account", () => {
    render(
      <RollbackVerification
        state={{ ...unchangedState, traderBytesUnchanged: false }}
        mode="place"
      />,
    );
    expect(screen.getByText("Rollback verification failed")).toBeInTheDocument();
  });

  it("labels simulation state proof as read-only, not atomic rollback", () => {
    render(<RollbackVerification state={unchangedState} mode="simulation" />);
    expect(screen.getByText("Read-only · session state unchanged")).toBeInTheDocument();
    expect(screen.queryByText("Atomic rollback verified")).not.toBeInTheDocument();
  });
});
