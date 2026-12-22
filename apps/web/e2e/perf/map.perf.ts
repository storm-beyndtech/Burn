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

  let work = 0;
  await results.measure("panZoomFrameP95", async () => {
    const report = await record(page, () => panAndZoom(page, stage));
    work = report.workP95;
    return report.frameP95;
  });
  results.metrics.panZoomWorkP95 = work;
  await still(page);

  // Play runs one pass of the case (REPLAY_MS) from the clock; it's over when the button offers
  // Play again.
  const map = page.getByTestId("operation-map");
  await results.measure("replayFrameP95", async () => {
    await page.evaluate(() => window.burnPerf.page?.rewind());
    await still(page);
    const report = await record(page, async () => {
      await map.getByRole("button", { name: "Play replay" }).click();
      await expect(map.getByRole("button", { name: "Pause replay" })).toBeVisible();
      await expect(map.getByRole("button", { name: "Play replay" })).toBeVisible({
        timeout: 120_000,
      });
    });
    work = report.workP95;
    return report.frameP95;
  });
  results.metrics.replayWorkP95 = work;

  results.write();
  results.budget("open", 1_000);
  results.budget("panZoomFrameP95", 16.7);
  results.budget("replayFrameP95", 33);
});
