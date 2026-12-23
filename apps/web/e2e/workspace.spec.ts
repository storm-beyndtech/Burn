import { expect, type Page, test } from "@playwright/test";

const group = (page: Page, tab: string) =>
  page.locator(".dv-groupview").filter({ has: page.locator(".dv-tab", { hasText: tab }) });

test.use({ viewport: { width: 1440, height: 900 } });

test("opens the default arrangement between the fixed bars", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("banner")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Views" })).toBeVisible();
  await expect(page.getByRole("contentinfo")).toBeVisible();

  const tabsOf = (tab: string) => group(page, tab).locator(".dv-tab");
  await expect(tabsOf("Explorer")).toHaveText(["Explorer", "Search", "Entities", "Runs"]);
  await expect(tabsOf("map")).toHaveText(["map", "WAL-001.md", "graph", "proof", "campaign"]);
  await expect(tabsOf("timeline")).toHaveText(["timeline"]);
  await expect(tabsOf("Inspector")).toHaveText(["Inspector"]);

  const box = async (testId: string) => page.getByTestId(testId).boundingBox();
  expect((await box("workspace"))?.y).toBe(0);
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

test("the timeline opens as a slim strip that fits its lanes, and its edge drags", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const view = page.getByTestId("timeline-view");
  await expect(view).toHaveAttribute("data-state", "default", { timeout: 30_000 });
  const height = async (tab: string) => (await group(page, tab).boundingBox())?.height ?? 0;
  expect(await height("timeline")).toBeLessThanOrEqual(200);
  expect(await height("map")).toBeGreaterThanOrEqual(900 * 0.75);
  // Every lane and the axis show: nothing in the view is cut off or scrolls.
  const cut = await view.evaluate((root) => {
    const bottom = root.getBoundingClientRect().bottom;
    return [root, ...root.querySelectorAll("*")]
      .filter((each) => each.scrollHeight > each.clientHeight + 1 && each.clientHeight > 0)
      .filter((each) => /auto|scroll/.test(getComputedStyle(each).overflowY))
      .map((each) => each.className.toString())
      .concat(
        [...root.querySelectorAll("text")]
          .filter((each) => each.getBoundingClientRect().bottom > bottom)
          .map((each) => each.textContent ?? ""),
      );
  });
  expect(cut).toEqual([]);

  const before = await height("timeline");
  const box = await group(page, "timeline").boundingBox();
  if (!box) throw new Error("no timeline group");
  await page.mouse.move(box.x + box.width / 2, box.y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y - 150, { steps: 5 });
  await page.mouse.up();
  expect(await height("timeline")).toBeGreaterThan(before + 100);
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

  const rail = page.getByTestId("activitybar");
  await expect(rail).toHaveCSS("background-color", chrome);
  await expect(rail).toHaveCSS("border-right-color", line);

  const status = page.getByTestId("statusbar");
  await expect(status).toHaveCSS("background-color", chrome);
  await expect(status).toHaveCSS("border-top-color", line);
  await expect(status).toHaveCSS("color", muted);
  await expect(status).toHaveCSS("font-family", /Geist Mono/);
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
