import { expect, test } from "@playwright/test";

test.describe.configure({ mode: "serial", timeout: 240_000 });

test("overview run-the-demo commits then rolls back with proof", async ({ page }) => {
  await page.goto("/");
  const run = page.getByRole("button", { name: "Run the demo" });
  await expect(run).toBeEnabled({ timeout: 90_000 });
  await run.click();

  await expect(page.getByText("Rejected and rolled back")).toBeVisible({ timeout: 150_000 });
  await expect(page.getByText("Committed", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("unchanged").first()).toBeVisible();
  await expect(page.getByText(/against the fixture expectation/i)).toHaveCount(0);
});

test("execute runs all 20 real simulations and reports the fixture", async ({ page }) => {
  await page.goto("/execution");
  await page.getByRole("button", { name: "Run all 20 scenarios" }).click();
  await expect(page.getByText(/10\/10 pass · 10\/10 refused/)).toBeVisible({
    timeout: 180_000,
  });
  await expect(page.getByText(/against the fixture expectation/i)).toHaveCount(0);
});

test("recorded replay is clearly labeled and shows the recorded rollback", async ({ page }) => {
  await page.goto("/execution");
  await page.getByRole("link", { name: "Recorded replay" }).click();
  await expect(page).toHaveURL(/mode=replay/);
  await expect(page.getByText("Recorded replay: real LiteSVM run, not live")).toBeVisible();
  await expect(page.getByText("Recorded 20-scenario board")).toBeVisible();
  await expect(page.getByText("MAINTENANCE_CAP").first()).toBeVisible();
});

test("health failure shows warming first, then the replay fallback", async ({ page }) => {
  await page.clock.install();
  await page.route("**/api/sandbox/health", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        ok: false,
        error: { code: "sandbox_unreachable", message: "offline" },
      }),
    }),
  );
  await page.goto("/");
  await page.clock.fastForward(3_000);
  await expect(
    page.getByText("Waking the sandbox, about 30-60s on first visit"),
  ).toBeVisible();
  await page.clock.runFor(95_000);
  await expect(page.getByText("The sandbox did not become ready.")).toBeVisible();
  await expect(page.getByRole("link", { name: "View recorded replay" })).toBeVisible();
});
