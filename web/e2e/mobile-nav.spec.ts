import { expect, test } from "@playwright/test";

test.setTimeout(240_000);

test("mobile shell: five labelled bottom routes, no drawer, no overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  // Wait for the fail-closed readiness gate rather than a decorative label.
  await expect(page.getByRole("button", { name: "Start simulation" })).toBeEnabled({
    timeout: 90_000,
  });

  const mobileNav = page.getByRole("navigation", { name: "Mobile primary navigation" });
  await expect(mobileNav).toBeVisible();
  await expect(mobileNav.getByRole("link")).toHaveCount(5);
  await expect(mobileNav.locator("svg")).toHaveCount(5);
  await expect(page.getByRole("button", { name: /open navigation/i })).toHaveCount(0);
  await expect(page.locator("aside")).toHaveCount(0);

  const labels = ["Overview", "Execute", "Limits", "History", "System"];
  for (const label of labels) {
    await expect(mobileNav.getByRole("link", { name: label })).toBeVisible();
  }
  const texts = (await mobileNav.getByRole("link").allTextContents()).map((text) =>
    text.trim(),
  );
  expect(texts).toEqual(labels);
  await expect(mobileNav.getByRole("link", { name: "Overview" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await mobileNav.getByRole("link", { name: "Execute" }).click();
  await expect(page).toHaveURL(/\/execution$/, { timeout: 90_000 });
  await expect(page.getByRole("heading", { name: "Execute" })).toBeVisible({ timeout: 90_000 });
  await expect(mobileNav.getByRole("link", { name: "Execute" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  const widths = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(widths.scroll).toBeLessThanOrEqual(widths.client + 1);

  await page.setViewportSize({ width: 768, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Primary navigation" })).toBeVisible();
  await expect(mobileNav).toBeHidden();
  const tabletWidths = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(tabletWidths.scroll).toBeLessThanOrEqual(tabletWidths.client + 1);
});
