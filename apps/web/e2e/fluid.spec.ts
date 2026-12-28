import { expect, type Page, test } from "@playwright/test";

// BW-07-20: the layout moved about by hand and by keys, and back as it was after a reload. What is
// asked at the end of each is the layout as it is kept, and not only what is on screen.

test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

const item = (page: Page, name: string) =>
  page.getByTestId("activity-bar").getByRole("button", { name });
const tab = (page: Page, name: string) =>
  page.locator(".dv-groupview:visible .dv-tab", { hasText: name });
const group = (page: Page, name: string) =>
  page.locator(".dv-groupview:visible").filter({ has: page.locator(".dv-tab", { hasText: name }) });
const menu = async (page: Page, name: string, action: string) => {
  await tab(page, name).click({ button: "right" });
  await page.getByRole("menuitem", { name: action }).click();
};

/** Every group on screen: its tabs, and where it is. */
const arrangement = (page: Page) =>
  page.locator(".dv-groupview:visible").evaluateAll((groups) =>
    groups
      .map((each) => {
        const { x, y, width, height } = each.getBoundingClientRect();
        const tabs = [...each.querySelectorAll(".dv-tab")].map((one) => one.textContent?.trim());
        return `${tabs.join(" ")} ${[x, y, width, height].map(Math.round).join(" ")}`;
      })
      .sort(),
  );

interface Leaf {
  type: string;
  data: Leaf[] | { views: string[] };
  visible?: boolean;
}
/** What is kept for the case: the tabs of each group of the grid, in order, and the views put away. */
const kept = (page: Page) =>
  page.evaluate(() => {
    const text = window.localStorage.getItem("burn.layout.sample");
    if (!text) return null;
    const { schema, dockview, hidden } = JSON.parse(text);
    const leaves = (node: Leaf): string[] =>
      Array.isArray(node.data)
        ? node.data.flatMap(leaves)
        : [`${node.data.views.join(" ")}${node.visible === false ? " (hidden)" : ""}`];
    return {
      schema,
      grid: leaves(dockview.grid.root),
      floating: (dockview.floatingGroups ?? []).map(
        (each: { data: { views: string[] } }) => each.data.views,
      ),
      left: dockview.edgeGroups.left.visible,
      hidden: hidden.map((each: { view: string }) => each.view),
    };
  });

async function open(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("operation-map")).not.toHaveAttribute("data-state", "loading", {
    timeout: 30_000,
  });
}
/** The same arrangement after the case is opened again. */
async function staysOverReload(page: Page) {
  const before = await arrangement(page);
  await page.reload();
  await expect.poll(() => arrangement(page)).toEqual(before);
}
const CENTRE = "map graph proof campaign waterfall";

test("a view is put away and comes back where it was, after a reload too", async ({ page }) => {
  await open(page);
  const start = await arrangement(page);

  // On screen but not in use: the first click uses it, the second puts it away.
  await item(page, "timeline").click();
  await expect(item(page, "timeline")).toHaveAttribute("aria-current", "true");
  await item(page, "timeline").click();
  await expect(tab(page, "timeline")).toHaveCount(0);
  await expect.poll(async () => (await kept(page))?.grid).toEqual([CENTRE, "timeline (hidden)"]);
  await staysOverReload(page);
  await item(page, "timeline, hidden").click();
  await expect.poll(() => arrangement(page)).toEqual(start);

  await tab(page, "graph").hover();
  await tab(page, "graph").getByRole("button", { name: "Close tab" }).click();
  await expect.poll(async () => (await kept(page))?.hidden).toEqual(["graph"]);
  await staysOverReload(page);
  await item(page, "graph, hidden").click();
  await expect.poll(() => arrangement(page)).toEqual(start);

  await page.keyboard.press("Control+b");
  await expect.poll(async () => (await kept(page))?.left).toBe(false);
  await staysOverReload(page);
  await page.keyboard.press("Control+b");
  await expect.poll(() => arrangement(page)).toEqual(start);
});

test("a tab is dragged to an edge, onto another strip and back, and undone", async ({ page }) => {
  await open(page);
  const start = await arrangement(page);
  await tab(page, "proof").click();
  const inside = group(page, "proof").locator(".dv-content-container");
  const box = await inside.boundingBox();
  if (!box) throw new Error("no centre");
  await tab(page, "proof").dragTo(inside, {
    targetPosition: { x: box.width - 40, y: box.height / 2 },
    force: true,
  });
  await expect
    .poll(async () => (await kept(page))?.grid)
    .toEqual(["map graph campaign waterfall", "proof", "timeline"]);

  // The files join it, and leave no empty strip at the side.
  // Not on its very middle, which is neither before the tab nor after it.
  await item(page, "files").dragTo(tab(page, "proof"), { targetPosition: { x: 12, y: 12 } });
  await expect.poll(async () => (await kept(page))?.left).toBe(false);
  expect((await group(page, "map").boundingBox())?.x).toBeLessThanOrEqual(49);
  await staysOverReload(page);

  await menu(page, "proof", "Reset layout");
  await expect.poll(() => arrangement(page)).toEqual(start);
  await page.keyboard.press("Control+Alt+z");
  await expect
    .poll(async () => (await kept(page))?.grid.some((tabs) => tabs.includes("explorer")))
    .toBe(true);
  await menu(page, "proof", "Reset layout");
  await expect.poll(() => arrangement(page)).toEqual(start);

  // A second view at the left brings the tabs there, and they go with it.
  await expect(tab(page, "files")).toBeHidden();
  await item(page, "campaign").dragTo(page.getByRole("tree"));
  await expect(tab(page, "files")).toBeVisible();
  await expect(tab(page, "campaign")).toBeVisible();
  await page.keyboard.press("Control+Alt+z");
  await expect.poll(() => arrangement(page)).toEqual(start);
  await expect(tab(page, "files")).toBeHidden();
});

test("a view dragged from the bar goes where it is dropped", async ({ page }) => {
  await open(page);
  await tab(page, "proof").click();
  const inside = group(page, "proof").locator(".dv-content-container");
  const box = await inside.boundingBox();
  if (!box) throw new Error("no centre");
  await item(page, "campaign").dragTo(inside, {
    targetPosition: { x: box.width / 2, y: box.height - 30 },
    force: true,
  });
  await expect
    .poll(async () => (await kept(page))?.grid)
    .toEqual(["map graph proof waterfall", "campaign", "timeline"]);
});

test("a group fills the window, and Escape gives every size back", async ({ page }) => {
  await open(page);
  await menu(page, "graph", "Split right");
  await expect(group(page, "graph")).toBeVisible();
  const before = await arrangement(page);
  await group(page, "graph").getByRole("button", { name: "Full screen" }).click();
  await expect(page.locator(".dv-groupview:visible")).toHaveCount(1);
  expect((await group(page, "graph").boundingBox())?.width).toBe(1440 - 48);
  await page.locator("body").press("Escape");
  await expect.poll(() => arrangement(page)).toEqual(before);
});

test("the timeline floats, moves and is put back", async ({ page }) => {
  await open(page);
  const start = await arrangement(page);
  await menu(page, "timeline", "Float");
  const box = async () => (await group(page, "timeline").boundingBox()) ?? { x: 0, y: 0, width: 0 };
  const first = await box();
  const bar = page.locator(".dv-floating-titlebar, .dv-resize-container [class*=titlebar]").first();
  const handle = await bar.boundingBox();
  if (!handle) throw new Error("no handle");
  await page.mouse.move(handle.x + 200, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + 80, handle.y - 90, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await box()).x).toBeLessThan(first.x - 60);
  await expect.poll(async () => (await kept(page))?.floating).toEqual([["timeline"]]);
  await staysOverReload(page);

  await group(page, "timeline").getByRole("button", { name: "Put back" }).click();
  await expect.poll(() => arrangement(page)).toEqual(start);
});

test("a view in its own window keeps to the selection, and comes back when it closes", async ({
  page,
}) => {
  await open(page);
  await tab(page, "proof").click({ button: "right" });
  const opening = page.waitForEvent("popup");
  await page.getByRole("menuitem", { name: "Open in a window" }).click();
  const window = await opening;
  const claim = window.getByTestId("proof-view").getByRole("button", { name: /^HYP-001/ });
  await claim.click();
  // Picked there, shown here.
  await expect(page.getByTestId("inspector")).toBeVisible();
  await expect(window.locator("html")).toHaveAttribute("data-theme", "burn-dark");
  await expect(window).toHaveTitle("proof · Burn");

  await window.close();
  await expect(tab(page, "proof")).toBeVisible();
  await expect(item(page, "proof")).toHaveAttribute("data-place", "shown");
});

test("the keys do it all", async ({ page }) => {
  await open(page);
  const start = await arrangement(page);
  await page.keyboard.press("Alt+3");
  await expect(item(page, "graph")).toHaveAttribute("data-place", "shown");
  await page.keyboard.press("Control+\\");
  await expect
    .poll(async () => (await kept(page))?.grid)
    .toEqual(["map proof campaign waterfall", "graph", "timeline"]);
  await page.keyboard.press("Control+Alt+ArrowLeft");
  await expect
    .poll(async () => (await kept(page))?.grid)
    .toEqual(["map proof campaign waterfall graph", "timeline"]);
  await page.keyboard.press("Control+Alt+w");
  await expect.poll(async () => (await kept(page))?.hidden).toEqual(["graph"]);
  for (let step = 0; step < 3; step += 1) await page.keyboard.press("Control+Alt+z");
  await expect.poll(() => arrangement(page)).toEqual(start);
});

test("a layout that can't be read opens the case as the first time", async ({ page }) => {
  await open(page);
  const start = await arrangement(page);
  for (const broken of [
    "{",
    '{"schema":1,"dockview":{"grid":{"root":{}},"panels":{}},"hidden":[],"lifted":{}}',
  ]) {
    await page.evaluate((text) => {
      window.addEventListener("pagehide", () =>
        window.localStorage.setItem("burn.layout.sample", text),
      );
    }, broken);
    await page.reload();
    await expect.poll(() => arrangement(page)).toEqual(start);
  }
});
