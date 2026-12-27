import { expect, type Page, test } from "@playwright/test";

// BW-03-07: the status bar shows the theme in use and opens the theme picker. From the keyboard
// alone: arrows preview a theme on the whole workstation, Enter keeps it, Escape puts back the
// one in use. Nothing is saved until a theme is kept.

test.use({ colorScheme: "dark" });

async function open(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByTestId("operation-map")).toHaveAttribute("data-state", "default", {
    timeout: 30_000,
  });
  await page.evaluate(() => document.fonts.ready);
}

const html = (page: Page) => page.locator("html");
const trigger = (page: Page) => page.getByTestId("statusbar").getByRole("button");
const picker = (page: Page) => page.getByRole("listbox", { name: "Theme" });
const saved = (page: Page) => page.evaluate(() => localStorage.getItem("burn.theme"));

test("the status bar names the theme in use", async ({ page }) => {
  await open(page);

  await expect(trigger(page)).toHaveText("Burn Dark");
  await expect(trigger(page)).toHaveAttribute("aria-haspopup", "listbox");
  await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
});

test("arrows preview, Escape reverts, Enter keeps, from the keyboard alone", async ({ page }) => {
  await open(page);
  await trigger(page).focus();

  // Enter opens on the theme in use, which is the selected row.
  await page.keyboard.press("Enter");
  await expect(picker(page)).toBeVisible();
  await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");
  const inUse = picker(page).getByRole("option", { name: /Burn Dark/ });
  await expect(inUse).toBeFocused();
  await expect(inUse).toHaveAttribute("aria-selected", "true");

  // An arrow previews the next theme on the whole workstation, without saving it.
  await page.keyboard.press("ArrowDown");
  await expect(picker(page).getByRole("option", { name: /Rugburn Dark/ })).toBeFocused();
  await expect(html(page)).toHaveAttribute("data-theme", "rugburn-dark");
  expect(await saved(page)).toBeNull();

  // Escape puts back the theme in use and returns focus to the status bar.
  await page.keyboard.press("Escape");
  await expect(picker(page)).toBeHidden();
  await expect(html(page)).toHaveAttribute("data-theme", "burn-dark");
  await expect(trigger(page)).toBeFocused();
  await expect(trigger(page)).toHaveText("Burn Dark");
  expect(await saved(page)).toBeNull();

  // An arrow on the status bar opens it too; End and Home jump, and Enter keeps the theme.
  await page.keyboard.press("ArrowUp");
  await expect(picker(page)).toBeVisible();
  await page.keyboard.press("End");
  await expect(html(page)).toHaveAttribute("data-theme", "rugburn-light");
  await page.keyboard.press("Home");
  await expect(html(page)).toHaveAttribute("data-theme", "burn-dark");
  await page.keyboard.press("ArrowUp");
  await expect(html(page)).toHaveAttribute("data-theme", "rugburn-light");
  await page.keyboard.press("Enter");
  await expect(picker(page)).toBeHidden();
  await expect(html(page)).toHaveAttribute("data-theme", "rugburn-light");
  await expect(trigger(page)).toBeFocused();
  await expect(trigger(page)).toHaveText("Rugburn Light");
  expect(await saved(page)).toBe("rugburn-light");

  // The choice outlives a reload.
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-theme", "rugburn-light");
  await expect(trigger(page)).toHaveText("Rugburn Light");
});

test("a press outside dismisses it and puts back the theme in use", async ({ page }) => {
  await open(page);
  await trigger(page).click();
  await expect(picker(page)).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect(html(page)).toHaveAttribute("data-theme", "rugburn-dark");

  await page.getByTestId("timeline-view").click({ position: { x: 5, y: 5 } });
  await expect(picker(page)).toBeHidden();
  await expect(html(page)).toHaveAttribute("data-theme", "burn-dark");
  expect(await saved(page)).toBeNull();
});

test("a click on a row keeps that theme", async ({ page }) => {
  await open(page);
  await trigger(page).click();
  await picker(page)
    .getByRole("option", { name: /Rugburn Dark/ })
    .click();

  await expect(picker(page)).toBeHidden();
  await expect(html(page)).toHaveAttribute("data-theme", "rugburn-dark");
  expect(await saved(page)).toBe("rugburn-dark");
});

test("each row samples its own theme's colours", async ({ page }) => {
  await open(page);
  await trigger(page).click();

  // The Rugburn Light row's ground swatch is Rugburn Light's surface-0 inside Burn Dark.
  const ground = picker(page)
    .locator('[data-theme-scope="rugburn-light"]')
    .locator('[data-token="surface0"]');
  await expect(ground).toHaveCSS("background-color", "rgb(239, 239, 237)");
});

test("the picker open over the frame, previewing Rugburn Light", async ({ page }) => {
  await open(page);
  await trigger(page).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("End");
  await expect(html(page)).toHaveAttribute("data-theme", "rugburn-light");
  // The graph, map and timeline are masked: their looks are the workshop's (BW-06-19).
  await expect(page).toHaveScreenshot("theme-picker-1440.png", {
    animations: "disabled",
    mask: ["operation-map", "graph-view", "timeline-view"].map((id) =>
      page.getByTestId(id).filter({ visible: true }),
    ),
  });
});
