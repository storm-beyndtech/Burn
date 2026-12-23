import { expect, type Locator, type Page, test } from "@playwright/test";

// BW-06-18: on the sample case, the map keeps the analyst's mental map. Running the clock and
// toggling a layer and then putting them back gives the same picture, pixel for pixel, so nothing
// moved; and a selection shows in the graph, the map and the timeline throughout. Positions, the
// camera and Re-layout are checked node by node in packages/viz/test/continuity.

test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

const map = (page: Page) => page.getByTestId("operation-map");
const graph = (page: Page) => page.getByTestId("graph-view");
const timeline = (page: Page) => page.getByTestId("timeline-view");
const focusSelection = (view: Locator) =>
  view.getByRole("button", { name: "Focus the selection", includeHidden: true });

async function open(page: Page) {
  await page.goto("/");
  await expect(map(page)).toHaveAttribute("data-state", "default", { timeout: 30_000 });
  await expect(timeline(page)).toHaveAttribute("data-state", "default");
}

/**
 * The map's canvas once two frames in a row agree: sigma has drawn and the labels are in. The
 * footer's counts are hidden: they say where the clock is, which is not the picture. (A mask
 * would change size with the text.) Focus leaves first, so a focus ring isn't the picture either.
 */
async function settled(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const stage = page.getByTestId("operation-stage");
  const shot = {
    animations: "disabled" as const,
    style: '[data-testid="operation-map"] p { visibility: hidden; }',
  };
  let last = await stage.screenshot(shot);
  await expect
    .poll(
      async () => {
        await page.waitForTimeout(250);
        const next = await stage.screenshot(shot);
        const same = next.equals(last);
        last = next;
        return same;
      },
      { timeout: 20_000 },
    )
    .toBe(true);
  return last;
}

async function selectedEverywhere(page: Page) {
  await expect(focusSelection(map(page))).toBeEnabled();
  await expect(focusSelection(graph(page))).toBeEnabled();
  await expect(timeline(page).getByTestId("timeline-mark").first()).toBeAttached();
}

test("the clock and the layers put back give the same picture", async ({ page }) => {
  await open(page);
  const start = await settled(page);

  // The clock to a point in the case, then to its end: the end shows everything again.
  const clock = timeline(page).getByTestId("timeline-clock");
  await clock.focus();
  for (let step = 0; step < 3; step += 1) await page.keyboard.press("PageDown");
  expect((await settled(page)).equals(start)).toBe(false);
  await clock.focus();
  await page.keyboard.press("End");
  expect((await settled(page)).equals(start)).toBe(true);

  // Each layer off, then on again. The sample case has funds and fee payers but names no signers,
  // so layers 3 and 4 have nothing to take away; putting them back must still change nothing.
  const stage = page.getByTestId("operation-stage");
  for (const [key, shows] of [
    ["1", true],
    ["2", true],
    ["3", false],
    ["4", false],
  ] as const) {
    await stage.focus();
    await page.keyboard.press(key);
    expect((await settled(page)).equals(start)).toBe(!shows);
    await stage.focus();
    await page.keyboard.press(key);
    expect((await settled(page)).equals(start)).toBe(true);
  }
});

test("a selection shows in the graph, the map and the timeline throughout", async ({ page }) => {
  await open(page);
  await settled(page);
  const stage = page.getByTestId("operation-stage");
  await stage.focus();
  await expect(async () => {
    await page.keyboard.press("ArrowRight");
    await expect(map(page).locator("[aria-live]")).toHaveText(/wallet/, { timeout: 500 });
  }).toPass({ timeout: 15_000 });
  await page.keyboard.press("Enter");
  await selectedEverywhere(page);

  await timeline(page).getByTestId("timeline-clock").focus();
  await page.keyboard.press("PageDown");
  await selectedEverywhere(page);
  await stage.focus();
  await page.keyboard.press("2");
  await selectedEverywhere(page);
  await page.keyboard.press("2");
  await page.locator(".dv-tab", { hasText: "graph" }).click();
  await selectedEverywhere(page);
});
