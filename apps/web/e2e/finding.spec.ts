import { expect, type Page, test } from "@playwright/test";

// BW-07-07, BW-07-34: finding things by keys alone. The palette of files, the palette of
// commands, and the search inside the files.

test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

const palette = (page: Page) => page.getByRole("dialog");
const typed = (page: Page) => palette(page).getByRole("combobox");
const search = (page: Page) => page.getByRole("textbox", { name: "Search every file" });

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("tree")).toBeVisible({ timeout: 30_000 });
});

test("Ctrl+P finds a file by a few letters and opens it", async ({ page }) => {
  await page.keyboard.press("Control+p");
  await expect(typed(page)).toBeFocused();
  await typed(page).fill("00_CASE");
  await expect(palette(page).getByRole("option").first()).toContainText("00_CASE");
  await page.keyboard.press("Enter");
  await expect(palette(page)).toHaveCount(0);
  await expect(page.locator(".dv-tab:visible", { hasText: "00_CASE" })).toHaveCount(1);
});

test("Ctrl+K runs a command, and Escape leaves everything as it was", async ({ page }) => {
  await page.keyboard.press("Control+k");
  await expect(typed(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(palette(page)).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "burn-dark");

  await page.keyboard.press("Control+k");
  await typed(page).fill("light");
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "rugburn-light");
});

test("Ctrl+Shift+F searches inside the files, and a line found opens its file", async ({
  page,
}) => {
  await page.keyboard.press("Control+Shift+F");
  await expect(search(page)).toBeFocused();
  // The left side shows one of its views at a time.
  await expect(page.getByRole("tree")).toBeHidden();
  await search(page).fill("HYP-001");
  const found = page.getByTestId("search").getByRole("button").filter({ hasText: "HYP-001" });
  await expect(found.first()).toBeVisible({ timeout: 10_000 });
  const before = await page.locator(".dv-tab:visible").count();
  await found.first().click();
  await expect(page.locator(".dv-tab:visible")).toHaveCount(before + 1);
  await expect(search(page)).toHaveValue("HYP-001");
});

test("a layout kept before there was a search comes back whole, and the search joins it", async ({
  page,
}) => {
  const item = (name: string) =>
    page.getByTestId("activity-bar").getByRole("button", { name, exact: true });
  const kept = () => page.evaluate(() => window.localStorage.getItem("burn.layout.sample") ?? "");
  await page.locator(".dv-tab:visible", { hasText: "timeline" }).getByRole("button").click();
  await expect(item("timeline, hidden")).toBeVisible();
  await expect.poll(kept).toContain('"timeline"');
  expect(await kept()).not.toContain('"search"');

  await page.reload();
  await expect(item("timeline, hidden")).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press("Control+Shift+F");
  await expect(search(page)).toBeFocused();
  await expect(item("timeline, hidden")).toBeVisible();
});
