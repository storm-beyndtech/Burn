import { expect, type Page, test } from "@playwright/test";

const group = (page: Page, tab: string) =>
  page.locator(".dv-groupview").filter({ has: page.locator(".dv-tab", { hasText: tab }) });

test.use({ viewport: { width: 1440, height: 900 } });

// Layout shifts that no input caused. Keyboard toggles count as input, so any shift here would be
// the layout moving on its own after the toggle.
async function watchShifts(page: Page) {
  await page.evaluate(() => {
    const target = window as unknown as { unexpectedShift: number };
    target.unexpectedShift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as unknown as {
        value: number;
        hadRecentInput: boolean;
      }[]) {
        if (!entry.hadRecentInput) target.unexpectedShift += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: false });
  });
  return () =>
    page.evaluate(() => (window as unknown as { unexpectedShift: number }).unexpectedShift);
}

test("Ctrl+B hides and restores the left group at its previous size", async ({ page }) => {
  await page.goto("/");
  const left = group(page, "Explorer");
  await expect(left).toBeVisible();

  // Resize first, so "previous size" is not just the default.
  const edge = await left.boundingBox();
  if (!edge) throw new Error("no left group");
  const before = edge.width;
  // The sash on the left group's right edge.
  const sashes = await page
    .locator(".dv-sash")
    .evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().toJSON() as DOMRect),
    );
  const box = sashes.find(
    (sash) => sash.height > sash.width && Math.abs(sash.x - (edge.x + edge.width)) <= sash.width,
  );
  if (!box) throw new Error("no sash on the left group's edge");
  // Grab it near the top: halfway down, the sash between map and timeline crosses it.
  const grab = { x: box.x + box.width / 2, y: box.y + 100 };
  await page.mouse.move(grab.x, grab.y);
  await page.mouse.down();
  await page.mouse.move(grab.x + 60, grab.y, { steps: 5 });
  await page.mouse.up();
  const resized = (await left.boundingBox())?.width ?? 0;
  expect(resized).toBeGreaterThan(before);

  const shift = await watchShifts(page);
  await page.keyboard.press("Control+b");
  await expect(left).toBeHidden();
  await page.keyboard.press("Control+b");
  await expect(left).toBeVisible();
  expect((await left.boundingBox())?.width).toBe(resized);
  expect(await shift()).toBe(0);
});

test("a hidden group keeps its views and their state", async ({ page }) => {
  await page.goto("/");
  const left = group(page, "Explorer");
  const counter = page.locator('[data-view-id="explorer"]').getByTestId("placeholder-counter");
  await counter.click();
  await counter.click();
  await expect(counter).toHaveText("Count: 2");

  await page.keyboard.press("Control+b");
  await expect(left).toBeHidden();
  await page.keyboard.press("Control+b");
  await expect(left).toBeVisible();
  await expect(counter).toHaveText("Count: 2");
});

test("Ctrl+Alt+B toggles the right group and leaves the left alone", async ({ page }) => {
  await page.goto("/");
  const right = group(page, "Inspector");
  const left = group(page, "Explorer");
  const width = (await right.boundingBox())?.width;

  await page.keyboard.press("Control+Alt+b");
  await expect(right).toBeHidden();
  await expect(left).toBeVisible();
  await page.keyboard.press("Control+Alt+b");
  await expect(right).toBeVisible();
  expect((await right.boundingBox())?.width).toBe(width);
});
