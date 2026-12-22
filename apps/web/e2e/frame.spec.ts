import { expect, type Page, test } from "@playwright/test";

// BW-02-11: the frame as it first opens. Any change to the chrome's spacing, sizes or colours
// shows up here; component states are the workshop's job. The first run follows the OS
// preference (BW-03-04): dark opens Burn Dark, light opens Rugburn Light. The graph, map and
// timeline are masked where they show: their looks are the workshop's (BW-06-19).

async function open(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.goto("/");
  await expect(page.getByTestId("operation-map")).toHaveAttribute("data-state", "default", {
    timeout: 30_000,
  });
  await page.evaluate(() => document.fonts.ready);
}

const shot = (page: Page) => ({
  animations: "disabled" as const,
  mask: ["operation-map", "graph-view", "timeline-view"].map((id) =>
    page.getByTestId(id).filter({ visible: true }),
  ),
});

test.describe("Burn Dark", () => {
  test.use({ colorScheme: "dark" });

  test("the frame at 1440px", async ({ page }) => {
    await open(page, 1440, 900);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "burn-dark");
    await expect(page).toHaveScreenshot("frame-1440.png", shot(page));
  });

  test("the frame at 390px", async ({ page }) => {
    await open(page, 390, 844);
    await expect(page.getByTestId("frame")).toHaveAttribute("data-layout", "mobile");
    await expect(page).toHaveScreenshot("frame-390.png", shot(page));
  });
});

test.describe("Rugburn Light", () => {
  test.use({ colorScheme: "light" });

  test("the frame at 1440px", async ({ page }) => {
    await open(page, 1440, 900);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "rugburn-light");
    await expect(page.locator("html")).toHaveAttribute("data-polarity", "light");
    await expect(page).toHaveScreenshot("frame-1440-rugburn-light.png", shot(page));
  });

  test("the frame at 390px", async ({ page }) => {
    await open(page, 390, 844);
    await expect(page).toHaveScreenshot("frame-390-rugburn-light.png", shot(page));
  });
});

test.describe("switching", () => {
  test.use({ colorScheme: "dark" });

  test("a theme chosen in another window applies within 100ms, without a remount", async ({
    context,
  }) => {
    const page = await context.newPage();
    await open(page, 1440, 900);
    const counter = page.locator('[data-view-id="explorer"]').getByTestId("placeholder-counter");
    await counter.click();
    await expect(counter).toHaveText("Count: 1");
    // A remount would build a new Frame element, so a mark on this one tells.
    await page.getByTestId("frame").evaluate((frame) => frame.setAttribute("data-mark", "kept"));

    // From the storage event to the first frame painted after the new colours land.
    const switched = page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let start = 0;
          window.addEventListener("storage", () => {
            start = performance.now();
          });
          window.addEventListener("themechange", () =>
            requestAnimationFrame(() => resolve(performance.now() - start)),
          );
        }),
    );
    const other = await context.newPage();
    await other.goto("/");
    await other.evaluate(() => window.localStorage.setItem("burn.theme", "rugburn-light"));

    expect(await switched).toBeLessThan(100);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "rugburn-light");
    await expect(page.getByTestId("frame")).toHaveAttribute("data-mark", "kept");
    await expect(counter).toHaveText("Count: 1");

    // The choice persists: a fresh load opens it even though the OS prefers dark.
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "rugburn-light");
  });
});
