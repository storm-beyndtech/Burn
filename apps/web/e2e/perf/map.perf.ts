import { expect, test } from "@playwright/test";
import {
  idlePaints,
  openPerfPage,
  panAndZoom,
  Results,
  record,
  replay,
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

  await results.measureFrames("replay", () => replay(page));

  results.write();
  results.budget("theme", 100);
  results.budget("open", 1_000);
  results.budget("panZoomFrameP95", 16.7);
  results.budget("panZoomLagP95", 50);
  results.budget("replayFrameP95", 33);
});
