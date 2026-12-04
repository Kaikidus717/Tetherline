import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { EnvironmentBadge } from "@/components/layout/environment-badge";

describe("environment badge", () => {
  it("always states that the app is local simulation and not live trading", () => {
    render(<EnvironmentBadge />);
    expect(screen.getByText("LiteSVM")).toBeInTheDocument();
    expect(screen.getByText(/Local simulation · not live trading/i)).toBeInTheDocument();
  });
});
