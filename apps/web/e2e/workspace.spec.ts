import { expect, type Page, test } from "@playwright/test";

const group = (page: Page, tab: string) =>
  page.locator(".dv-groupview").filter({ has: page.locator(".dv-tab", { hasText: tab }) });

test.use({ viewport: { width: 1440, height: 900 } });

test("opens the default arrangement between the fixed bars", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("banner")).toHaveText("Burn Workstation");
  await expect(page.getByRole("navigation", { name: "Views" })).toBeVisible();
  await expect(page.getByRole("contentinfo")).toBeVisible();

  const tabsOf = (tab: string) => group(page, tab).locator(".dv-tab");
  await expect(tabsOf("Explorer")).toHaveText(["Explorer", "Search", "Entities", "Runs"]);
  await expect(tabsOf("map")).toHaveText(["map", "WAL-001.md", "graph"]);
  await expect(tabsOf("timeline")).toHaveText(["timeline"]);
  await expect(tabsOf("Inspector")).toHaveText(["Inspector"]);

  const box = async (testId: string) => page.getByTestId(testId).boundingBox();
  expect((await box("titlebar"))?.height).toBe(44);
  expect((await box("activitybar"))?.width).toBe(48);
  expect((await box("statusbar"))?.height).toBe(24);
  expect((await group(page, "Explorer").boundingBox())?.width).toBe(240);
  expect((await group(page, "Inspector").boundingBox())?.width).toBe(280);
});

test("drags a placeholder tab into another group", async ({ page }) => {
  await page.goto("/");
  const timeline = group(page, "timeline");
  await expect(timeline.locator(".dv-tab")).toHaveText(["timeline"]);

  const mapTab = page.locator(".dv-tab", { hasText: "map" });
  await mapTab.dragTo(timeline.locator(".dv-content-container"));

  await expect(timeline.locator(".dv-tab")).toHaveText(["timeline", "map"]);
  await expect(group(page, "WAL-001.md").locator(".dv-tab")).toHaveText(["WAL-001.md", "graph"]);
  await expect(page.locator('[data-view-id="map"]')).toBeVisible();
});
