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
  await expect(tabsOf("map")).toHaveText(["map", "WAL-001.md", "graph", "proof", "campaign"]);
  await expect(tabsOf("timeline")).toHaveText(["timeline"]);
  await expect(tabsOf("Inspector")).toHaveText(["Inspector"]);

  const box = async (testId: string) => page.getByTestId(testId).boundingBox();
  expect((await box("titlebar"))?.height).toBe(44);
  expect((await box("activitybar"))?.width).toBe(48);
  expect((await box("statusbar"))?.height).toBe(24);
  expect((await group(page, "Explorer").boundingBox())?.width).toBe(240);
  expect((await group(page, "Inspector").boundingBox())?.width).toBe(280);
});

test("no view covers the tabs of its group", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("timeline-view")).toHaveAttribute("data-state", "default", {
    timeout: 30_000,
  });
  for (const front of ["map", "proof", "campaign"]) {
    await page.locator(".dv-tab", { hasText: front }).click();
    const covered = await page.locator(".dv-tab:visible").evaluateAll((tabs) =>
      tabs
        .filter((tab) => {
          const { x, y, width, height } = tab.getBoundingClientRect();
          const top = document.elementFromPoint(x + width / 2, y + height / 2);
          return !(top && tab.contains(top));
        })
        .map((tab) => tab.textContent?.trim()),
    );
    expect(covered).toEqual([]);
  }
});

test("draws the bars as the replay chrome", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);

  // Colours are read back from the tokens, so the test checks roles, not hex codes.
  const token = (name: string) =>
    page.evaluate((variable) => {
      const probe = document.createElement("span");
      probe.style.color = `var(${variable})`;
      document.body.append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    }, name);
  const chrome = await token("--surface-0");
  const line = await token("--border");
  const muted = await token("--text-muted");

  const title = page.getByTestId("titlebar");
  await expect(title).toHaveCSS("background-color", chrome);
  await expect(title).toHaveCSS("border-bottom-color", line);

  const rail = page.getByTestId("activitybar");
  await expect(rail).toHaveCSS("background-color", chrome);
  await expect(rail).toHaveCSS("border-right-color", line);

  const status = page.getByTestId("statusbar");
  await expect(status).toHaveCSS("background-color", chrome);
  await expect(status).toHaveCSS("border-top-color", line);
  await expect(status).toHaveCSS("color", muted);
  await expect(status).toHaveCSS("font-family", /Geist Mono/);

  const question = page.getByRole("banner").getByText("Burn Workstation");
  await expect(question).toHaveCSS("font-family", /Plus Jakarta Sans/);
  expect(await page.evaluate(() => document.fonts.check('600 14px "Plus Jakarta Sans"'))).toBe(
    true,
  );
});

test("drags a view's tab into another group", async ({ page }) => {
  await page.goto("/");
  const timeline = group(page, "timeline");
  await expect(timeline.locator(".dv-tab")).toHaveText(["timeline"]);

  const mapTab = page.locator(".dv-tab", { hasText: "map" });
  await mapTab.dragTo(timeline.locator(".dv-content-container"));

  await expect(timeline.locator(".dv-tab")).toHaveText(["timeline", "map"]);
  await expect(group(page, "WAL-001.md").locator(".dv-tab")).toHaveText([
    "WAL-001.md",
    "graph",
    "proof",
    "campaign",
  ]);
  await expect(page.getByTestId("operation-map")).toBeVisible();
});
