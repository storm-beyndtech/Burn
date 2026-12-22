import { expect, test } from "@playwright/test";
import {
  idlePaints,
  openPerfPage,
  panAndZoom,
  Results,
  record,
  still,
  toFirstPaint,
} from "./harness";

// BW-06-16: OperationMap against 08-guardrails, on the whole launch desk: open with its layout
// from cache, idle, pan and zoom, and the clock played across the whole case.

test("OperationMap: the whole launch desk opened, idle, panned and zoomed, and played", async ({
  page,
}) => {
  const stage = await openPerfPage(page, "map");
  const label = (await stage.getAttribute("aria-label")) ?? "";
  const [, wallets = "0", links = "0"] = /([\d,]+) wallets?, ([\d,]+) links?/.exec(label) ?? [];
  const counts = {
    wallets: Number(wallets.replaceAll(",", "")),
    links: Number(links.replaceAll(",", "")),
  };
  expect(counts.wallets, "the map draws the desk's wallets").toBeGreaterThan(0);
  const results = new Results("map", { counts });

  await results.measure("open", () =>
    toFirstPaint(page, () => page.evaluate(() => window.burnPerf.page?.reopen() ?? 0)),
  );

  expect(await idlePaints(page), "the map paints while idle").toBe(0);

  await results.measureFrames("panZoom", () => record(page, () => panAndZoom(page, stage)));
  await still(page);

  await results.measure("theme", () =>
    toFirstPaint(page, () => page.evaluate(() => window.burnPerf.page?.theme() ?? 0)),
  );

  // Play runs one pass of the case (REPLAY_MS) from the clock; it's over when the button offers
  // Play again.
  const map = page.getByTestId("operation-map");
  await results.measureFrames("replay", async () => {
    await page.evaluate(() => window.burnPerf.page?.rewind());
    await still(page);
    return record(page, async () => {
      const play = map.getByRole("button", { name: "Play replay" });
      await play.click();
      // In software a frame can take seconds: wait for the clock to move, then for the pass to end.
      await expect
        .poll(() => page.evaluate(() => window.burnPerf.page?.cursor() ?? 0), {
          timeout: 120_000,
        })
        .toBeGreaterThan(0);
      await expect(play).toBeVisible({ timeout: 120_000 });
    });
  });

  results.write();
  results.budget("theme", 100);
  results.budget("open", 1_000);
  results.budget("panZoomFrameP95", 16.7);
  results.budget("replayFrameP95", 33);
});
