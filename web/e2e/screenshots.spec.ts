import { expect, test } from "@playwright/test";

const routes: Array<{ name: string; path: string }> = [
  { name: "overview", path: "/" },
  { name: "execute", path: "/execution" },
  { name: "limits", path: "/risk" },
  { name: "history", path: "/history" },
  { name: "system", path: "/infrastructure" },
];

for (const width of [390, 1440]) {
  test(`screenshot pass at ${width}px with no horizontal overflow`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const route of routes) {
      await page.goto(route.path);
      await page.waitForTimeout(1_200);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${route.name} overflows at ${width}px`).toBeLessThanOrEqual(1);
      await page.screenshot({
        path: `test-results/screens/${route.name}-${width}.png`,
        fullPage: true,
      });
    }
  });
}
