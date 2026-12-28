import { expect, type Page, test } from "@playwright/test";

const desktop = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };
/** Every view that is always there; the Inspector comes with a selection. */
const VIEWS = ["files", "map", "graph", "proof", "campaign", "agents", "timeline"];

const group = (page: Page, tab: string) =>
  page.locator(".dv-groupview").filter({ has: page.locator(".dv-tab", { hasText: tab }) });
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

  // The title bar, the Workspace, the ActivityBar. No StatusBar.
  const top = (await page.getByRole("banner").boundingBox())?.height ?? 0;
  const workspace = await page.getByTestId("workspace").boundingBox();
  const bar = await page.getByTestId("activity-bar").boundingBox();
  expect(workspace).toMatchObject({ x: 0, y: top, width: phone.width });
  expect(bar?.y).toBe(top + (workspace?.height ?? 0));
  expect((bar?.y ?? 0) + (bar?.height ?? 0)).toBe(phone.height);
  await expect(page.getByTestId("statusbar")).toBeHidden();

  // One group, every view a tab in it, the centre view still in front.
  await expect(page.locator(".dv-groupview:visible")).toHaveCount(1);
  expect((await tabs(page)).sort()).toEqual([...VIEWS].sort());
  await expect(map(page)).toBeVisible();

  // The bar switches views, as the tabs do.
  await page.getByTestId("activity-bar").getByRole("button", { name: "proof" }).click();
  await expect(page.getByTestId("proof-view")).toBeVisible();
  await expect(map(page)).toBeHidden();
});

test("on a phone a selection adds a tab without leaving the view, and clearing it takes it away", async ({
  page,
}) => {
  await page.setViewportSize(phone);
  await page.goto("/");
  await page.locator(".dv-tab", { hasText: "proof" }).click();
  await page
    .getByTestId("proof-view")
    .getByRole("button", { name: /^HYP-001/ })
    .click({ timeout: 30_000 });
  const inspector = page.getByTestId("inspector");
  await expect.poll(() => tabs(page)).toContain("Inspector");
  await expect(page.getByTestId("proof-view")).toBeVisible();

  await page.locator(".dv-tab", { hasText: "Inspector" }).click();
  await expect(inspector).toBeVisible();
  await inspector.getByRole("button", { name: "Close" }).click();
  await expect(inspector).toHaveCount(0);
  await expect.poll(async () => (await tabs(page)).sort()).toEqual([...VIEWS].sort());
});

test("widening back to 1440px restores the arrangement without remounting a view", async ({
  page,
}) => {
  await page.setViewportSize(desktop);
  await page.goto("/");
  await expect(group(page, "map")).toBeVisible();
  const before = await arrangement(page);
  // A remount would build new elements, so a mark on the old ones tells.
  await map(page).evaluate((element) => element.setAttribute("data-mark", "kept"));

  await page.setViewportSize(phone);
  await expect(page.getByTestId("frame")).toHaveAttribute("data-layout", "mobile");
  await expect(page.locator(".dv-groupview:visible")).toHaveCount(1);
  await page.locator(".dv-tab", { hasText: "map" }).click();
  await expect(map(page)).toHaveAttribute("data-mark", "kept");

  await page.setViewportSize(desktop);
  await expect(page.getByTestId("frame")).not.toHaveAttribute("data-layout");
  await expect(page.getByTestId("statusbar")).toBeVisible();
  await expect.poll(() => arrangement(page)).toEqual(before);
  await expect(map(page)).toHaveAttribute("data-mark", "kept");
  // Every view comes back once: none lost, none rebuilt beside the original.
  expect((await tabs(page)).sort()).toEqual([...VIEWS].sort());
});

test("what was picked on a phone is beside the views once it is wide again", async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.goto("/");
  await page.locator(".dv-tab", { hasText: "proof" }).click();
  await page
    .getByTestId("proof-view")
    .getByRole("button", { name: /^HYP-001/ })
    .click({ timeout: 30_000 });
  const inspector = page.getByTestId("inspector");
  await expect(inspector).toBeVisible();

  await page.setViewportSize(phone);
  await expect(page.locator(".dv-groupview:visible")).toHaveCount(1);
  expect(await tabs(page)).toContain("Inspector");

  await page.setViewportSize(desktop);
  await expect(page.locator(".dv-groupview:visible")).toHaveCount(4);
  await expect(inspector).toBeVisible();
  await inspector.getByRole("button", { name: "Close" }).click();
  await expect(page.locator(".dv-groupview:visible")).toHaveCount(3);
});
