import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ProofStrip } from "@/components/command/proof-strip";

describe("proof strip", () => {
  it("reports the verified hosted MCP smoke count and no stale 14/14", () => {
    render(<ProofStrip />);
    expect(screen.getByText("Hosted MCP smoke 17/17")).toBeInTheDocument();
    expect(screen.queryByText(/14\/14/)).toBeNull();
  });
});
