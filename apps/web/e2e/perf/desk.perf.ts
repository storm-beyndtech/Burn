import { test } from "@playwright/test";
import {
  dragHub,
  hover,
  openPerfPage,
  panAndZoom,
  Results,
  record,
  replay,
  still,
  type View,
} from "./harness";

// BW-06-43: both views on the case the app opens, whose links the map draws one by one. Everything
// an analyst does with the pointer: hover, zoom, press and drag, from empty canvas and on a hub.

const VIEWS: { view: View; empty: { x: number; y: number } }[] = [
  { view: "graph", empty: { x: 0.1, y: 0.9 } },
  { view: "map", empty: { x: 0.5, y: 0.97 } },
];

for (const { view, empty } of VIEWS) {
  test(`the desk as the app opens it, in the ${view}`, async ({ page }) => {
    const stage = await openPerfPage(page, view, "desk");
    const counts = await page.evaluate(() => window.burnPerf.page?.counts());
    const results = new Results(`desk-${view}`, { counts });
    await results.measureFrames("hover", () => record(page, () => hover(page, stage)));
    await still(page);
    await results.measureFrames("panZoom", () =>
      record(page, () => panAndZoom(page, stage, empty)),
    );
    await still(page);
    // The map has a hub in its middle.
    await results.measureFrames(view === "graph" ? "hubPull" : "drag", () =>
      view === "graph" ? dragHub(page, stage) : record(page, () => panAndZoom(page, stage)),
    );
    if (view === "map") await results.measureFrames("replay", () => replay(page));
    results.write();
    for (const name of ["panZoom", "drag"]) results.budget(`${name}LagP95`, 50);
    // Most of the case moves with the hub, so a frame more than the rest.
    results.budget("hubPullLagP95", 60);
    for (const name of ["hover", "panZoom", "drag", "hubPull"])
      results.budget(`${name}Freeze`, 200);
    if (view === "map") results.budget("replayFrameP95", 33);
  });
}
