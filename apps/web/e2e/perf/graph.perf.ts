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

// BW-06-14: GraphView against 08-guardrails, on the launch desk cut to 20,000 nodes and 60,000
// edges. The global view: open with its layout from cache, pan and zoom, idle. The local view two
// rings out, a theme switch, and a filter put on and taken off, each timed to its first paint.

test("GraphView: global at 20k nodes and 60k edges, local depth 2, a filter change", async ({
  page,
}) => {
  const stage = await openPerfPage(page, "graph");
  const counts = await page.evaluate(() => window.burnPerf.page?.counts());
  const results = new Results("graph", { counts });

  await results.measure("open", () =>
    toFirstPaint(page, () => page.evaluate(() => window.burnPerf.page?.reopen() ?? 0)),
  );

  expect(await idlePaints(page), "the global graph paints while idle").toBe(0);

  // From empty canvas: the busiest hub stands at the centre, and a drag there moves it.
  await results.measureFrames("panZoom", () =>
    record(page, () => panAndZoom(page, stage, { x: 0.1, y: 0.4 })),
  );
  await still(page);

  await results.measure("theme", () =>
    toFirstPaint(page, () => page.evaluate(() => window.burnPerf.page?.theme() ?? 0)),
  );

  // On hides most of the nodes; off brings them back. The first paint has every node and link right;
  // the labels settle after it, and toFirstPaint waits for that before the next.
  const filter = (on: boolean) =>
    toFirstPaint(page, () => page.evaluate((on) => window.burnPerf.page?.filter(on) ?? 0, on));
  await results.measure("filter", async () => {
    const ms = await filter(true);
    await filter(false);
    return ms;
  });
  await results.measure("filterOff", async () => {
    await filter(true);
    return filter(false);
  });

  await results.measure("localDepth2", async () => {
    const ms = await toFirstPaint(page, () =>
      page.evaluate(() => window.burnPerf.page?.local() ?? 0),
    );
    await toFirstPaint(page, () => page.evaluate(() => window.burnPerf.page?.global() ?? 0));
    return ms;
  });

  // Last, since it moves nodes: the busiest hub dragged with everything that hangs from it. It has
  // no budget yet; the number is written down so it can't grow unseen.
  await results.measureFrames("hubDrag", () => record(page, () => panAndZoom(page, stage)));

  results.write();
  results.budget("panZoomFrameP95", 16.7);
  results.budget("panZoomLagP95", 50);
  results.budget("localDepth2", 100);
  results.budget("theme", 100);
  results.budget("filter", 100);
  results.budget("filterOff", 100);
});
