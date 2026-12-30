import { expect, type Page, test } from "@playwright/test";

// BW-07-24: the case's files at the left, and one of them open beside the map.

test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

const tree = (page: Page) => page.getByRole("tree", { name: "Files" });
const row = (page: Page, name: string) => tree(page).getByRole("treeitem", { name });
const tab = (page: Page, name: string) => page.locator(".dv-tab", { hasText: name });
const text = (page: Page) => page.getByTestId("markdown-text");
const width = async (page: Page, id: string) =>
  Math.round((await page.getByTestId(id).boundingBox())?.width ?? 0);

async function open(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("operation-map")).toHaveAttribute("data-state", "default", {
    timeout: 30_000,
  });
  await expect(tree(page)).toBeVisible();
}

test("a file opens beside the map: a look the next one replaces, or a tab that stays", async ({
  page,
}) => {
  await open(page);
  const scripts = () =>
    page.evaluate(
      () =>
        performance.getEntriesByType("resource").filter(({ name }) => /\.js$/.test(name)).length,
    );
  const before = await scripts();

  await row(page, "00_CASE.md").click();
  await expect(text(page)).toContainText("case id");
  await expect(row(page, "00_CASE.md")).toHaveAttribute("aria-selected", "true");
  await expect(tab(page, "00_CASE.md").locator("[data-preview]")).toHaveCSS("font-style", "italic");
  // The text editor came with the file, and not with the app.
  expect(await scripts()).toBeGreaterThan(before);

  await row(page, "observations").click();
  await row(page, "OBS-001.md").dblclick();
  await expect(tab(page, "00_CASE.md")).toHaveCount(0);
  await expect(tab(page, "OBS-001.md").locator("[data-preview]")).toHaveCount(0);
  // The folder's forty notes push the rest out of sight, where no row is drawn.
  await page.keyboard.press("End");
  await row(page, "01_TIMELINE.md").click();
  await expect(tab(page, "OBS-001.md")).toBeVisible();

  // The map is where it was, and with it in front no file is marked.
  await tab(page, "map").click();
  await expect(page.getByTestId("operation-map")).toBeVisible();
  await expect(tree(page).getByRole("treeitem", { selected: true })).toHaveCount(0);
  await tab(page, "OBS-001.md").click();
  await expect(row(page, "OBS-001.md")).toHaveAttribute("aria-selected", "true");
});

test("the keys go through the files and open one", async ({ page }) => {
  await open(page);
  await tree(page).focus();
  await page.keyboard.press("End");
  await page.keyboard.press("Home");
  await page.keyboard.type("00");
  await page.keyboard.press("Enter");
  await expect(text(page)).toContainText("case id");
  // The tree keeps the focus, so the next key moves on.
  await expect(tree(page)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await expect(tab(page, "01_TIMELINE.md").locator("[data-preview]")).toBeVisible();
});

test("the largest table of the case opens, sorts, and shows its own text", async ({ page }) => {
  await open(page);
  await row(page, "data").click();
  await row(page, "derived").click();
  await row(page, "transfers.csv").click();
  const table = page.getByTestId("csv-viewer").getByRole("table");
  await expect(table.getByRole("rowheader").first()).toHaveText("2", { timeout: 15_000 });
  await table.getByRole("button", { name: "lamports" }).click();
  await expect(table.getByRole("columnheader", { name: "lamports" })).toHaveAttribute(
    "aria-sort",
    "ascending",
  );
  await page.getByRole("button", { name: "Show the file's own text" }).click();
  await expect(page.getByTestId("code-text")).toContainText("signature");
});

test("the folder a row is in stays at the top, and a scrollbar shows only under the pointer", async ({
  page,
}) => {
  await open(page);
  const bar = page.getByTestId("explorer").getByTestId("scroll-area-thumb");
  await row(page, "observations").click();
  await page.mouse.move(48 + 20, 300);
  await expect(bar).toBeVisible();
  await page.mouse.wheel(0, 300);
  const held = page.getByTestId("held-folders");
  await expect(held).toContainText("observations");

  await page.mouse.move(900, 300);
  await expect(bar).toHaveCount(0);

  // It is a way back to where the folder starts.
  await held.getByText("observations").click();
  await expect(held).toHaveCount(0);
  await expect(row(page, "OBS-001.md")).toBeVisible();
});

test("hiding the sidebar gives its room to the views, and it comes back as wide as it was", async ({
  page,
}) => {
  await open(page);
  expect(await width(page, "explorer")).toBe(240);
  expect(await width(page, "operation-map")).toBeGreaterThanOrEqual(1151);

  await page.mouse.move(48 + 240, 300);
  await page.mouse.down();
  await page.mouse.move(48 + 300, 300, { steps: 5 });
  await page.mouse.up();
  const wide = await width(page, "explorer");
  expect(wide).toBeGreaterThan(280);
  await row(page, "observations").click();

  await page.getByTestId("activity-bar").getByRole("button", { name: "files" }).click();
  await expect.poll(() => width(page, "operation-map")).toBe(1440 - 48);
  await page.getByTestId("activity-bar").getByRole("button", { name: "files, hidden" }).click();
  await expect.poll(() => width(page, "explorer")).toBe(wide);
  await expect(row(page, "OBS-001.md")).toBeVisible();

  await page.keyboard.press("Control+b");
  await expect.poll(() => width(page, "operation-map")).toBe(1440 - 48);
  await page.keyboard.press("Control+b");
  await expect.poll(() => width(page, "explorer")).toBe(wide);
});

test("on a phone the files are a tab, and one opened there is still open on a wide window", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await tab(page, "files").click();
  await row(page, "00_CASE.md").click({ timeout: 30_000 });
  await expect(text(page)).toContainText("case id");

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(tree(page)).toBeVisible();
  await expect(text(page)).toContainText("case id");
  await expect(tab(page, "00_CASE.md")).toHaveCount(1);
});

test("the pane opens a file beside the map, at the line", async ({ page }) => {
  await open(page);
  await tab(page, "proof").click();
  await page
    .getByTestId("proof-view")
    .getByRole("button", { name: /^HYP-001/ })
    .click();
  const pane = page.getByTestId("inspector");
  await pane.getByRole("button", { name: "Open the file" }).click();
  await expect(tab(page, "HYP-001.md")).toBeVisible();
  await expect(page.locator(".cm-place")).toHaveCount(1);
  // What was picked is still picked.
  await expect(pane).toContainText("HYP-001");

  await pane.getByRole("button", { name: /^HYP-001\.md, line / }).click();
  await expect(tab(page, "HYP-001.md")).toHaveCount(1);
  await expect(page.locator(".cm-place")).toBeInViewport();
});

test("a note's links open notes, and an address in one picks the wallet", async ({ page }) => {
  await open(page);
  await row(page, "00_CASE.md").click();
  await expect(page.getByRole("heading", { name: "Subject" })).toBeVisible();
  await expect(text(page)).not.toContainText("[[");

  await text(page).getByRole("link", { name: "WAL-001" }).first().click();
  await expect(tab(page, "WAL-001.md")).toBeVisible();
  await expect(page.getByTestId("inspector")).toHaveCount(0);
  await text(page)
    .getByRole("link", { name: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/ })
    .click();
  await expect(page.getByTestId("inspector")).toContainText("WAL-001");
  await expect(tab(page, "WAL-001.md")).toBeVisible();
});

test("a click into a file draws no border round it, and the keyboard's place shows whole", async ({
  page,
}) => {
  await open(page);
  await row(page, "00_CASE.md").click();
  const editor = page
    .locator(".cm-editor", { has: text(page) })
    .or(text(page).locator(".cm-editor"));
  await editor.first().click();
  await expect(editor.first()).toHaveCSS("outline-style", "none");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(editor.first()).toHaveCSS("outline-style", "solid");
  // Two pixels in: the line between the panes lies over the first.
  await expect(editor.first()).toHaveCSS("outline-offset", "-2px");
});
