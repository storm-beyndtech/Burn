import { expect, type Page, test } from "@playwright/test";

const group = (page: Page, tab: string) =>
  page.locator(".dv-groupview").filter({ has: page.locator(".dv-tab", { hasText: tab }) });

/** The title bar, over everything. */
const TITLE = 44;

test.use({ viewport: { width: 1440, height: 900 } });

test("opens the default arrangement between the fixed bars", async ({ page }) => {
  await page.goto("/");

  // The title bar over everything: the way to any file or command.
  const banner = page.getByRole("banner");
  await expect(banner.getByRole("button", { name: "Find a file or a command" })).toBeVisible();
  expect((await banner.boundingBox())?.height).toBe(TITLE);
  // One item for every view but the Inspector, which comes with a selection.
  const bar = page.getByRole("navigation", { name: "Views" });
  await expect(bar.getByRole("button")).toHaveCount(9);
  expect((await bar.boundingBox())?.width).toBe(48);
  await expect(page.getByRole("contentinfo")).toBeVisible();

  const tabsOf = (tab: string) => group(page, tab).locator(".dv-tab");
  await expect(tabsOf("map")).toHaveText(["map", "graph", "proof", "campaign", "agents"]);
  await expect(tabsOf("timeline")).toHaveText(["timeline"]);
  // The files have no strip: their item in the bar names them and closes them.
  await expect(page.getByRole("tree")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".dv-tab:visible", { hasText: "files" })).toHaveCount(0);
  // Nothing is selected, so there is no right side; nothing unbuilt stands anywhere.
  await expect(page.locator(".dv-groupview:visible")).toHaveCount(3);
  await expect(page.getByTestId("placeholder-view")).toHaveCount(0);

  const box = async (testId: string) => page.getByTestId(testId).boundingBox();
  expect((await box("workspace"))?.y).toBe(TITLE);
  expect((await box("workspace"))?.x).toBe(48);
  expect((await box("statusbar"))?.height).toBe(24);
  expect((await box("explorer"))?.width).toBe(240);
  expect((await group(page, "map").boundingBox())?.width).toBeGreaterThanOrEqual(1151);
});

test("no view covers the tabs of its group", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("timeline-view")).toHaveAttribute("data-state", "default", {
    timeout: 30_000,
  });
  for (const front of ["map", "proof", "campaign", "agents"]) {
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

test("the timeline opens as a strip that fits, and its edge drags", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const view = page.getByTestId("timeline-view");
  await expect(view).toHaveAttribute("data-state", "default", { timeout: 30_000 });
  const height = async (tab: string) => (await group(page, tab).boundingBox())?.height ?? 0;
  expect(await height("timeline")).toBeLessThanOrEqual(110);
  expect(await height("map")).toBeGreaterThanOrEqual((900 - TITLE) * 0.84);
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

test("the timeline expands to its lanes, fills the window, and goes back", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("timeline-view")).toHaveAttribute("data-state", "default", {
    timeout: 30_000,
  });
  const own = group(page, "timeline");
  const height = async () => (await own.boundingBox())?.height ?? 0;
  const strip = await height();
  await expect(page.getByTestId("timeline-wallet")).toHaveCount(0);

  await own.getByRole("button", { name: "Expand" }).click();
  await expect.poll(height).toBeGreaterThan(300);
  await expect(page.getByTestId("timeline-wallet").first()).toBeVisible();

  await own.getByRole("button", { name: "Full screen" }).click();
  await expect.poll(height).toBe(900 - TITLE - 24);
  expect((await own.boundingBox())?.width).toBe(1440 - 48);
  await own.getByRole("button", { name: "Exit full screen" }).click();
  await expect(group(page, "map")).toBeVisible();
  // Nothing is selected, so leaving full screen brings back the files and no empty side with them.
  await expect(page.locator(".dv-groupview:visible")).toHaveCount(3);

  await own.getByRole("button", { name: "Shrink" }).click();
  await expect.poll(height).toBe(strip);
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
  await expect(group(page, "proof").locator(".dv-tab")).toHaveText([
    "graph",
    "proof",
    "campaign",
    "agents",
  ]);
  await expect(page.getByTestId("operation-map")).toBeVisible();
});
