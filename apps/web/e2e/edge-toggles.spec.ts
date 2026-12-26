import { expect, type Page, test } from "@playwright/test";

// The right side is there while something is selected, and only then. Ctrl+Alt+B puts it away.

test.use({ viewport: { width: 1440, height: 900 } });

const inspector = (page: Page) => page.getByTestId("inspector");
const width = async (page: Page) =>
  (await page.getByTestId("proof-view").boundingBox())?.width ?? 0;
const hypothesis = (page: Page) =>
  page.getByTestId("proof-view").getByRole("button", { name: /^HYP-001/ });

/** All the room there is beside the bar and the files, which stay (explorer.spec). */
const ALL = 1440 - 48 - 240;

async function open(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("operation-map")).toHaveAttribute("data-state", "default", {
    timeout: 30_000,
  });
  await page.locator(".dv-tab", { hasText: "proof" }).click();
  await expect(hypothesis(page)).toBeVisible();
}

test("nothing selected, no right side, and the keys don't bring an empty one", async ({ page }) => {
  await open(page);
  await expect(inspector(page)).toHaveCount(0);
  expect(await width(page)).toBeCloseTo(ALL, -1);

  await page.keyboard.press("Control+Alt+b");
  await expect(inspector(page)).toHaveCount(0);
  expect(await width(page)).toBeCloseTo(ALL, -1);
});

test("a selection opens it beside the view, and clearing it gives all the room back", async ({
  page,
}) => {
  await open(page);
  await hypothesis(page).click();
  await expect(inspector(page)).toBeVisible();
  const box = await inspector(page).boundingBox();
  expect(box?.width).toBe(360);
  // It takes room and covers nothing.
  expect(await width(page)).toBeLessThanOrEqual(ALL - 360);

  await inspector(page).getByRole("button", { name: "Close" }).click();
  await expect(inspector(page)).toHaveCount(0);
  await expect.poll(() => width(page)).toBeGreaterThanOrEqual(ALL - 1);
});

test("Ctrl+Alt+B puts it away and brings it back as wide as it was", async ({ page }) => {
  await open(page);
  await hypothesis(page).click();
  await expect(inspector(page)).toBeVisible();

  // The sash on its left edge, near the top: halfway down, the timeline's crosses it.
  const edge = await inspector(page).boundingBox();
  if (!edge) throw new Error("no right side");
  await page.mouse.move(edge.x, 100);
  await page.mouse.down();
  await page.mouse.move(edge.x - 60, 100, { steps: 5 });
  await page.mouse.up();
  const resized = (await inspector(page).boundingBox())?.width ?? 0;
  expect(resized).toBeGreaterThan(edge.width);

  await page.keyboard.press("Control+Alt+b");
  await expect(inspector(page)).toBeHidden();
  await expect.poll(() => width(page)).toBeGreaterThanOrEqual(ALL - 1);
  await page.keyboard.press("Control+Alt+b");
  await expect(inspector(page)).toBeVisible();
  expect((await inspector(page).boundingBox())?.width).toBe(resized);
});
