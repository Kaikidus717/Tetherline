import { expect, test } from "@playwright/test";

test.describe.configure({ mode: "serial", timeout: 240_000 });

test("desktop judge flow: readiness, fill, atomic rollback, history and infrastructure", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();

  // Fail-closed readiness: the start button only enables when /health reports
  // executionReady=true, not merely because the HTTP process answered.
  const start = page.getByRole("button", { name: "Start simulation" });
  await expect(start).toBeEnabled({ timeout: 90_000 });
  await expect(page.getByText("Sandbox provenance invalid")).toHaveCount(0);
  await expect(page.getByText("No active session")).toBeVisible();

  const desktopNav = page.getByRole("navigation", { name: "Primary navigation" });
  await expect(desktopNav).toBeVisible();
  await expect(desktopNav.getByRole("link")).toHaveCount(5);
  for (const label of ["Overview", "Execute", "Limits", "History", "System"]) {
    await expect(desktopNav.getByRole("link", { name: label })).toBeVisible();
  }
  await expect(desktopNav.getByRole("link", { name: "Overview" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.locator("aside")).toHaveCount(0);

  await start.click();
  const active = page.getByText("Active", { exact: true }).first();
  // A busy demo (rate limit or session cap) surfaces a Retry action.
  if (!(await active.isVisible({ timeout: 20_000 }).catch(() => false))) {
    const retry = page.getByRole("button", { name: "Retry" }).first();
    if (await retry.isVisible().catch(() => false)) {
      await retry.click();
    }
  }
  await expect(active).toBeVisible({ timeout: 120_000 });

  await desktopNav.getByRole("link", { name: "Execute" }).click();
  await expect(page).toHaveURL(/\/execution$/, { timeout: 90_000 });
  await expect(page.getByText("Order ticket")).toBeVisible({ timeout: 90_000 });

  // Read-only simulation: state proof, not a rollback.
  await page.getByRole("button", { name: "Simulate order" }).click();
  await expect(page.getByText("Read-only · session state unchanged")).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByText("Preview accepted").first()).toBeVisible();

  // Committing execution under the default mandate.
  await page.getByRole("button", { name: "Execute order" }).click();
  const executeDialog = page.getByRole("dialog");
  await expect(executeDialog).toBeVisible();
  await executeDialog.getByRole("button", { name: "Execute order" }).click();
  await expect(page.getByText("Committed state transition")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Executed", { exact: true }).first()).toBeVisible();

  // Switch to the risk-breach scenario (a new VM with a fresh mandate).
  await page.getByRole("button", { name: "Risk breach", exact: true }).click();
  const switchDialog = page.getByRole("dialog");
  await expect(switchDialog).toBeVisible();
  await switchDialog.getByRole("button", { name: "Switch scenario" }).click();
  await expect(page.getByRole("button", { name: "Risk breach", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
    { timeout: 60_000 },
  );
  await expect(page.getByText("Start a session")).toHaveCount(0);

  // Simulation refuses read-only with the real rule.
  await page.getByRole("button", { name: "Simulate order" }).click();
  await expect(page.getByText("Preview rejected").first()).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("MAINTENANCE_CAP").first()).toBeVisible();

  // Committing execution must roll back atomically with six-field proof.
  await page.getByRole("button", { name: "Execute order" }).click();
  const rejectionDialog = page.getByRole("dialog");
  await expect(rejectionDialog).toBeVisible();
  await rejectionDialog.getByRole("button", { name: "Execute order" }).click();
  await expect(page.getByText("Atomic rollback verified")).toBeVisible({ timeout: 60_000 });
  const rollbackProof = page.getByRole("region", { name: "Atomic rollback verified" });
  await expect(rollbackProof.getByText("Trader account bytes")).toBeVisible();
  await expect(rollbackProof.getByText("Mandate bytes")).toBeVisible();
  await expect(rollbackProof.getByText("Position · Hawkeye view")).toBeVisible();
  await expect(rollbackProof.getByText("Margin · Hawkeye view")).toBeVisible();
  await expect(rollbackProof.getByText("Orders used")).toBeVisible();
  await expect(rollbackProof.getByText("Last order slot")).toBeVisible();

  await page.getByRole("button", { name: "Close", exact: true }).click();
  const closeDialog = page.getByRole("dialog");
  await expect(closeDialog).toBeVisible();
  await closeDialog.getByRole("button", { name: "Close mandate" }).click();
  await expect(page.getByText("No active session")).toBeVisible({ timeout: 30_000 });

  await desktopNav.getByRole("link", { name: "History" }).click();
  await expect(page).toHaveURL(/\/history$/, { timeout: 90_000 });
  await expect(page.getByRole("heading", { name: "History" })).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText("Rejected").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Simulated").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Executed").first()).toBeVisible({ timeout: 30_000 });

  await desktopNav.getByRole("link", { name: "System" }).click();
  await expect(page).toHaveURL(/\/infrastructure$/, { timeout: 90_000 });
  await expect(page.getByRole("heading", { name: "System" })).toBeVisible({ timeout: 90_000 });
  await expect(page.getByRole("heading", { name: "Artifact provenance" })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByRole("heading", { name: "Test evidence" })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByText(/does not execute live trades/i)).toBeVisible({ timeout: 60_000 });
});
