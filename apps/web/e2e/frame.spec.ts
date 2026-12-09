import { expect, type Page, test } from "@playwright/test";

// BW-02-11: the frame as it first opens, in the M2 default theme (Burn Dark). Any change to the
// chrome's spacing, sizes or colours shows up here; component states are the workshop's job.

async function open(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.goto("/");
  await expect(page.locator('[data-view-id="map"]')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

test("the frame at 1440px", async ({ page }) => {
  await open(page, 1440, 900);
  await expect(page).toHaveScreenshot("frame-1440.png", { animations: "disabled" });
});

test("the frame at 390px", async ({ page }) => {
  await open(page, 390, 844);
  await expect(page.getByTestId("frame")).toHaveAttribute("data-layout", "mobile");
  await expect(page).toHaveScreenshot("frame-390.png", { animations: "disabled" });
});
