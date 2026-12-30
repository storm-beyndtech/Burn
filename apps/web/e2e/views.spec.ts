import { expect, type Page, test } from "@playwright/test";

// BW-06-19: the graph, the map and the timeline in their slots, on the sample case, sharing one
// selection. Their looks are the workshop's (the views' stories); this checks they're wired.

test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

const map = (page: Page) => page.getByTestId("operation-map");
const graph = (page: Page) => page.getByTestId("graph-view");
const inspector = (page: Page) => page.getByTestId("inspector");
const timeline = (page: Page) => page.getByTestId("timeline-view");
// The graph sits behind its tab, mounted but hidden, so its controls are looked up hidden too.
const focusSelection = (view: ReturnType<typeof map>) =>
  view.getByRole("button", { name: "Focus the selection", includeHidden: true });

async function open(page: Page) {
  await page.goto("/");
  // The case builds in a worker; the views say "loading" until its snapshot arrives.
  await expect(map(page)).toHaveAttribute("data-state", "default", { timeout: 30_000 });
  await expect(graph(page)).toHaveAttribute("data-state", "default");
  await expect(timeline(page)).toHaveAttribute("data-state", "default");
}

test("opens the sample case in the graph, map and timeline slots", async ({ page }) => {
  await open(page);

  await expect(page.locator('[data-view-id="map"]')).toHaveCount(0);
  await expect(page.locator('[data-view-id="graph"]')).toHaveCount(0);
  await expect(page.locator('[data-view-id="timeline"]')).toHaveCount(0);
  await expect(map(page)).not.toContainText(/\d+ wallets · \d+ links/);
  await map(page).getByRole("button", { name: "Key and counts" }).click();
  await expect(map(page)).toContainText(/\d+ wallets · \d+ links/);
  // Nothing is a placeholder, and nothing picked means no Inspector.
  await expect(page.locator("[data-view-id]")).toHaveCount(0);
  await expect(inspector(page)).toHaveCount(0);

  await expect(timeline(page).getByTestId("timeline-density")).toBeVisible();
});

test("a wallet selected on the map is selected in the graph and the timeline", async ({ page }) => {
  await open(page);
  await expect(focusSelection(map(page))).toBeDisabled();
  await expect(focusSelection(graph(page))).toBeDisabled();
  await expect(timeline(page).getByTestId("timeline-mark")).toHaveCount(0);

  // From the keyboard: an arrow puts the map's cursor on the wallet nearest the middle, and the
  // map names it; Enter selects it. The canvas starts once the layout and the font are in, so
  // the arrow is pressed until the map answers.
  const stage = page.getByTestId("operation-stage");
  await stage.focus();
  await expect(async () => {
    await page.keyboard.press("ArrowRight");
    await expect(map(page).locator("[aria-live]")).toHaveText(/wallet/, { timeout: 500 });
  }).toPass({ timeout: 15_000 });
  await page.keyboard.press("Enter");

  await expect(focusSelection(map(page))).toBeEnabled();
  // The graph stays mounted behind its tab, and reads the same selection.
  await expect(focusSelection(graph(page))).toBeEnabled();
  await expect(inspector(page)).toHaveAttribute("data-node", /^wallet:/);
  // The timeline marks the wallet's transfers.
  await expect(timeline(page).getByTestId("timeline-mark").first()).toBeAttached();

  // Escape on the graph clears it everywhere.
  await page.locator(".dv-tab", { hasText: "graph" }).click();
  // The panel shows a frame after its tab is clicked, and focus on a hidden element does nothing.
  await expect(page.getByTestId("graph-stage")).toBeVisible();
  await page.getByTestId("graph-stage").focus();
  await page.keyboard.press("Escape");
  await expect(focusSelection(map(page))).toBeDisabled();
  await expect(inspector(page)).toHaveCount(0);
  await expect(timeline(page).getByTestId("timeline-mark")).toHaveCount(0);
});

test("a claim's proof opens in its tab, and its evidence is selected in the graph", async ({
  page,
}) => {
  await open(page);
  await expect(map(page)).toBeVisible();
  await page.locator(".dv-tab", { hasText: "proof" }).click();
  const proof = page.getByTestId("proof-view");
  await expect(proof).toHaveAttribute("data-state", "default");
  await expect(proof.getByTestId("proof-summary")).toHaveText(/hypotheses and claims/);

  await proof.getByRole("button", { name: /^HYP-001/ }).click();
  await expect(proof.getByTestId("proof-tree")).toBeVisible();
  await expect(focusSelection(graph(page))).toBeEnabled();

  const evidence = proof.getByTestId("proof-evidence").first().getByRole("button").first();
  await evidence.click();
  await expect(evidence).toHaveAttribute("aria-pressed", "true");
  const picked = (await evidence.getAttribute("data-node-id")) as string;
  await expect(inspector(page)).toHaveAttribute("data-node", picked);
  await expect(proof.getByTestId("proof-tree")).toBeVisible();

  // The open proof is the view's own state: it is still there after another tab was in front.
  await page.locator(".dv-tab", { hasText: "map" }).click();
  await page.locator(".dv-tab", { hasText: "proof" }).click();
  await expect(proof.getByTestId("proof-tree")).toBeVisible();
});

test("a claim pressed in the Inspector is selected in the graph", async ({ page }) => {
  await open(page);
  await page.locator(".dv-tab", { hasText: "proof" }).click();
  const proof = page.getByTestId("proof-view");
  await proof.getByRole("button", { name: /^HYP-001/ }).click();
  await expect(inspector(page)).toHaveAttribute("data-node", "hypothesis:HYP-001");

  await inspector(page).getByTestId("claim-row").first().click();
  await expect(inspector(page)).not.toHaveAttribute("data-node", "hypothesis:HYP-001");
  await expect(inspector(page)).toHaveAttribute("data-node", /^(observation|claim|hypothesis):/);
  await expect(focusSelection(graph(page))).toBeEnabled();
});

test("a call picked in Runs shows its bar in the waterfall and what it asked", async ({ page }) => {
  await open(page);
  await page.locator(".dv-tab", { hasText: "agents" }).click();
  const waterfall = page.getByTestId("waterfall-view");
  await expect(waterfall).toHaveAttribute("data-state", "default");
  await expect(waterfall.getByTestId("waterfall-totals")).toContainText("2,000 calls");

  const runs = page.getByTestId("runs");
  await runs
    .getByRole("button", { name: /^Timed out/ })
    .first()
    .click();
  await runs
    .getByRole("button", { name: /No answer within/ })
    .nth(3)
    .click();
  const bar = waterfall.locator('[data-testid="waterfall-call"][aria-pressed="true"]');
  await expect(bar).toBeInViewport();
  await expect(bar).toHaveAttribute("data-result", "timeout");
  const call = page.getByTestId("agent-call-viewer");
  await expect(call).toContainText("No answer within");
  await expect(call.getByRole("textbox", { name: "Request" })).toContainText("address");

  // Something of the case picked next: the Inspector is back.
  await page.locator(".dv-tab", { hasText: "proof" }).click();
  await page
    .getByTestId("proof-view")
    .getByRole("button", { name: /^HYP-001/ })
    .click();
  await expect(inspector(page)).toHaveAttribute("data-node", "hypothesis:HYP-001");
  await expect(call).toHaveCount(0);
});

test("a campaign launch's wallets are selected in the map and the graph, and it stays open", async ({
  page,
}) => {
  await open(page);
  await expect(map(page)).toBeVisible();
  await page.locator(".dv-tab", { hasText: "campaign" }).click();
  const campaign = page.getByTestId("campaign-view");
  await expect(campaign).toHaveAttribute("data-state", "default");
  await expect(campaign.getByTestId("campaign-summary")).toHaveText(/of 120 launches/);
  await expect(focusSelection(map(page))).toBeDisabled();

  // The desk's creators launch again and again: the wallets that did it themselves.
  await campaign.getByRole("button", { name: "Creators only" }).click();
  await campaign.getByTestId("campaign-launch").nth(1).click();
  const picked = campaign.getByTestId("campaign-launch").nth(1);
  await expect(picked).toHaveAttribute("aria-current", "true");
  await expect(focusSelection(map(page))).toBeEnabled();
  await expect(focusSelection(graph(page))).toBeEnabled();

  await page.locator(".dv-tab", { hasText: "map" }).click();
  await page.locator(".dv-tab", { hasText: "campaign" }).click();
  await expect(picked).toHaveAttribute("aria-current", "true");
  await expect(campaign.getByRole("button", { name: "Creators only" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // The lower half takes what it is dragged to.
  const lower = campaign.getByRole("region").last();
  const before = (await lower.boundingBox())?.height ?? 0;
  const divider = campaign.getByRole("separator", { name: "Resize" });
  const line = await divider.boundingBox();
  if (!line) throw new Error("the divider is drawn");
  await page.mouse.move(line.x + line.width / 2, line.y + 2);
  await page.mouse.down();
  await page.mouse.move(line.x + line.width / 2, line.y - 78, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(async () => Math.round(((await lower.boundingBox())?.height ?? 0) - before))
    .toBeGreaterThan(60);
});
