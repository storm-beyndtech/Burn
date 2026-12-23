import { expect, type Page, test } from "@playwright/test";

const desktop = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };

const group = (page: Page, tab: string) =>
  page.locator(".dv-groupview").filter({ has: page.locator(".dv-tab", { hasText: tab }) });
const counter = (page: Page, view: string) =>
  page.locator(`[data-view-id="${view}"]`).getByTestId("placeholder-counter");
const map = (page: Page) => page.getByTestId("operation-map");
const tabs = (page: Page) =>
  page
    .locator(".dv-groupview:visible .dv-tab")
    .evaluateAll((elements) => elements.map((element) => element.textContent?.trim()));

/** Where each group sits, keyed by its first tab: the arrangement as a person sees it. */
const arrangement = (page: Page) =>
  page.locator(".dv-groupview:visible").evaluateAll((groups) =>
    Object.fromEntries(
      groups.map((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        const first = element.querySelector(".dv-tab")?.textContent?.trim();
        return [first, [x, y, width, height].map(Math.round)];
      }),
    ),
  );

test("at 390px the frame matches the mobile wireframe", async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto("/");
  await expect(page.getByTestId("frame")).toHaveAttribute("data-layout", "mobile");

  // TitleBar on top, the Workspace, then the ActivityBar along the bottom. No StatusBar.
  const title = await page.getByTestId("titlebar").boundingBox();
  const workspace = await page.getByTestId("workspace").boundingBox();
  const activity = await page.getByTestId("activitybar").boundingBox();
  if (!title || !workspace || !activity) throw new Error("a bar is missing");
  expect(title).toMatchObject({ y: 0, width: phone.width, height: 44 });
  expect(workspace).toMatchObject({ x: 0, y: 44, width: phone.width });
  expect(activity).toMatchObject({ x: 0, width: phone.width, height: 48 });
  expect(workspace.y + workspace.height).toBe(activity.y);
  expect(activity.y + activity.height).toBe(phone.height);
  await expect(page.getByTestId("statusbar")).toBeHidden();

  // One group, every view a tab in it, the centre view still in front.
  await expect(page.locator(".dv-groupview:visible")).toHaveCount(1);
  expect((await tabs(page)).sort()).toEqual(
    [
      "Entities",
      "Explorer",
      "Inspector",
      "Runs",
      "Search",
      "WAL-001.md",
      "graph",
      "proof",
      "campaign",
      "map",
      "timeline",
    ].sort(),
  );
  await expect(map(page)).toBeVisible();

  // The group's own tab strip switches views until ActivityBarItem lands.
  await page.locator(".dv-tab", { hasText: "Inspector" }).click();
  await expect(page.locator('[data-view-id="inspector"]')).toBeVisible();
  await expect(map(page)).toBeHidden();
});

test("widening back to 1440px restores the arrangement without remounting a view", async ({
  page,
}) => {
  await page.setViewportSize(desktop);
  await page.goto("/");
  await expect(group(page, "Explorer")).toBeVisible();
  const before = await arrangement(page);

  await counter(page, "explorer").click();
  await counter(page, "explorer").click();
  // A remount would build new elements, so a mark on the old ones tells.
  await counter(page, "explorer").evaluate((element) => element.setAttribute("data-mark", "kept"));
  await map(page).evaluate((element) => element.setAttribute("data-mark", "kept"));

  await page.setViewportSize(phone);
  await expect(page.getByTestId("frame")).toHaveAttribute("data-layout", "mobile");
  await expect(page.locator(".dv-groupview:visible")).toHaveCount(1);
  // The view clicked last stays in front; dockview leaves the other tabs' content out of the page.
  await expect(page.locator('[data-view-id="explorer"]')).toBeVisible();
  await expect(counter(page, "explorer")).toHaveText("Count: 2");
  await expect(counter(page, "explorer")).toHaveAttribute("data-mark", "kept");
  await page.locator(".dv-tab", { hasText: "map" }).click();
  await expect(map(page)).toHaveAttribute("data-mark", "kept");

  await page.setViewportSize(desktop);
  await expect(page.getByTestId("frame")).not.toHaveAttribute("data-layout");
  await expect(page.getByTestId("statusbar")).toBeVisible();
  await expect.poll(() => arrangement(page)).toEqual(before);
  await expect(counter(page, "explorer")).toHaveText("Count: 2");
  await expect(counter(page, "explorer")).toHaveAttribute("data-mark", "kept");
  await expect(map(page)).toHaveAttribute("data-mark", "kept");
  // Every view comes back once: none lost, none rebuilt beside the original.
  expect(new Set(await tabs(page)).size).toBe(11);
  await expect(page.locator(".dv-tab")).toHaveCount(11);
});

test("views in a hidden edge group stay out of the mobile group and stay hidden after", async ({
  page,
}) => {
  await page.setViewportSize(desktop);
  await page.goto("/");
  const right = group(page, "Inspector");
  await expect(right).toBeVisible();
  await page.keyboard.press("Control+Alt+b");
  await expect(right).toBeHidden();

  await page.setViewportSize(phone);
  await expect(page.locator(".dv-groupview:visible")).toHaveCount(1);
  expect(await tabs(page)).not.toContain("Inspector");

  await page.setViewportSize(desktop);
  // Left, centre and timeline come back; the right group stays hidden.
  await expect(page.locator(".dv-groupview:visible")).toHaveCount(3);
  await expect(right).toBeHidden();
  await page.keyboard.press("Control+Alt+b");
  await expect(right).toBeVisible();
});
