import { expect, type Page, test } from "@playwright/test";
import { type Capture, captures, heights, type State, themes, widths } from "./captures";

// Two things are held still so captures reproduce. The replay's `ws-in` entry slide replays
// whenever React remounts a drawer section, sometimes mid-capture; references show its end
// state, as the replay's own reduced-motion rule does for pane rows (case-workstation.css
// 161–164). The study's rail-foot mark is an animated SVG that reduced motion does not stop; it
// is hidden, keeping its place.
const stillness = [
  ".ws-pane li, .ws-note, .ws-drawer__section { animation: none !important; opacity: 1 !important; }",
  ".burn-rail-mark { visibility: hidden !important; }",
].join("\n");

async function open(page: Page, query: string) {
  await page.goto(`/${query}`);
  await page.locator("html[data-burn-review]").waitFor();
  await page.addStyleTag({ content: stillness });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(".ws-map canvas");
    return Boolean(canvas && canvas.clientWidth > 0 && canvas.width >= canvas.clientWidth);
  });
}

/** Opens a rail pane unless it is already the open one (pressing it again would close it). */
async function openPane(page: Page, label: string) {
  const item = page.locator(`.ws-rail button[aria-label="${label}"]`);
  if ((await item.getAttribute("data-active")) === null) await item.click();
  await page.locator(".ws-pane:not([hidden])").waitFor();
}

/** The first wallet the map's keyboard walk reaches, opened in the inspector: WAL-010, the funding origin. */
async function openWallet(page: Page) {
  await page.locator(".ws-map canvas").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await page.locator(".ws-drawer[data-open]").waitFor();
}

async function pin(page: Page) {
  await openWallet(page);
  await page.keyboard.press("p");
  await page.locator(".ws-note").waitFor();
}

async function enter(page: Page, state: State) {
  if (state === "pane:Open threads") await openPane(page, "Open threads");
  else if (state === "pane:Pinned") await openPane(page, "Pinned");
  else if (state === "wallet") await openWallet(page);
  else if (state === "pinned") await pin(page);
  else if (state === "tied") {
    await pin(page);
    await page.locator(".ws-note__tie select").selectOption({ index: 1 });
    await page.locator(".ws-note__stance").waitFor();
  } else if (state === "pinned-pane") {
    await pin(page);
    await openPane(page, "Pinned");
  } else if (state === "theme-menu") {
    await page.locator(".burn-theme > button").click();
    await page.locator(".burn-theme-menu:not([hidden])").waitFor();
  }
  // Rest the pointer on the title bar's empty end, so no capture carries a hover.
  await page.mouse.move(page.viewportSize()?.width ?? 0, 1);
  await settle(page);
}

/**
 * Waits for the faces a state brought into use (the drawer's mono weights load only when it
 * opens) and for every finite animation and transition to finish (the drawer's sections slide
 * in), then two more frames, so a capture never lands on a fallback face or mid-motion.
 */
async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (animation) =>
          animation.playState !== "running" ||
          animation.effect?.getTiming().iterations === Number.POSITIVE_INFINITY,
      ),
  );
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

/** One page per theme, width and state; each capture of that state is taken from it. */
const groups = new Map<State, Capture[]>();
for (const capture of captures)
  groups.set(capture.state, [...(groups.get(capture.state) ?? []), capture]);

for (const theme of themes) {
  for (const width of widths) {
    test.describe(`${theme.id} at ${width}px`, () => {
      test.use({ viewport: { width, height: heights[width] } });

      for (const [state, list] of groups) {
        test(state, async ({ page }) => {
          await open(page, theme.query);
          await enter(page, state);
          for (const capture of list) {
            const target = page.locator(capture.selector).first();
            if (!capture.widths.includes(width)) {
              await expect(target, `${capture.row} is hidden at ${width}px`).toBeHidden();
              continue;
            }
            await expect(target, `${capture.row} shows at ${width}px`).toBeVisible();
            await expect(target).toHaveScreenshot([capture.row, `${theme.id}-${width}.png`]);
          }
        });
      }
    });
  }
}
