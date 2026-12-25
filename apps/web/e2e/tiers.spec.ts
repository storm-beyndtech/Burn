import { expect, type Page, test } from "@playwright/test";

// BW-09-06: what was observed, what was derived and what is only a hypothesis never share a list.
// Each view says a claim's tier by the list it puts it in; the mark under the claim's name in the
// Inspector says it from the claim itself, so the one is checked against the other for every claim of the sample case.

test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

const TIERS = ["Observed", "Derived", "Hypothesis"];
const inspector = (page: Page) => page.getByTestId("inspector");
const proof = (page: Page) => page.getByTestId("proof-view");
/** The tier the selected claim states for itself. */
const knownAs = (page: Page) =>
  inspector(page).getByTestId("subject-header").getByTestId("evidence-tag");

async function openProof(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("operation-map")).toHaveAttribute("data-state", "default", {
    timeout: 30_000,
  });
  await page.locator(".dv-tab", { hasText: "proof" }).click();
  await expect(proof(page)).toHaveAttribute("data-state", "default");
}

const all = (page: Page) => proof(page).getByRole("button", { name: "All claims" });

test("the proof lists each tier's claims on their own, in order", async ({ page }) => {
  await openProof(page);
  const lists = proof(page).getByRole("region", { name: /^Claims · / });
  const names = await lists.evaluateAll((each) => each.map((list) => list.ariaLabel ?? ""));
  const tiers = names.map((name) => name.replace("Claims · ", ""));
  expect(tiers).toEqual(TIERS.filter((tier) => tiers.includes(tier)));
  expect(tiers.length).toBeGreaterThan(1);

  for (const tier of tiers) {
    const claims = await proof(page)
      .getByRole("region", { name: `Claims · ${tier}` })
      .locator("[data-node-id]")
      .evaluateAll((each) => each.map((claim) => claim.getAttribute("data-node-id") ?? ""));
    expect(claims.length).toBeGreaterThan(0);
    for (const claim of claims) {
      await proof(page).locator(`[data-node-id="${claim}"]`).click();
      await expect(inspector(page)).toHaveAttribute("data-node", claim);
      await expect(knownAs(page), claim).toHaveText(new RegExp(`${tier}$`));
      await all(page).click();
    }
  }
});

test("the Inspector lists each tier's claims on their own, in order", async ({ page }) => {
  await openProof(page);
  const hypotheses = await proof(page)
    .getByRole("region", { name: "Hypotheses" })
    .locator("[data-node-id]")
    .evaluateAll((each) => each.map((entry) => entry.getAttribute("data-node-id") ?? ""));
  let seen = 0;
  for (const hypothesis of hypotheses) {
    const back = async () => {
      if (await all(page).isVisible()) await all(page).click();
      await proof(page).locator(`[data-node-id="${hypothesis}"]`).click();
      await expect(inspector(page)).toHaveAttribute("data-node", hypothesis);
    };
    await back();
    const tiers = inspector(page).getByTestId("claims-tier");
    // Only the tiers that have a claim, still in their order.
    const names = await tiers.getByTestId("evidence-tag").allTextContents();
    expect(names).toEqual(TIERS.filter((tier) => names.includes(tier)));
    // None stands outside the three.
    const rows = await inspector(page).getByTestId("claim-row").count();
    expect(await tiers.getByTestId("claim-row").count()).toBe(rows);

    for (const [at, tier] of names.entries()) {
      const claims = tiers.nth(at).getByTestId("claim-row");
      for (let each = 0; each < (await claims.count()); each += 1) {
        await claims.nth(each).click();
        await expect(inspector(page)).not.toHaveAttribute("data-node", hypothesis);
        await expect(knownAs(page)).toHaveText(new RegExp(`${tier}$`));
        seen += 1;
        await back();
      }
    }
  }
  expect(seen).toBeGreaterThan(5);
});

test("the evidence for and against a hypothesis is in lists of one tier each", async ({ page }) => {
  await openProof(page);
  await proof(page)
    .getByRole("button", { name: /^HYP-001/ })
    .click();
  const lists = proof(page).getByRole("region", { name: /^(For|Against) · / });
  const names = await lists.evaluateAll((each) => each.map((list) => list.ariaLabel ?? ""));
  // What is missing has no tier, so it comes on its own, before the three.
  const order = ["For", "Against"].flatMap((side) =>
    ["Missing", ...TIERS].map((tier) => `${side} · ${tier}`),
  );
  expect(names.length).toBeGreaterThan(0);
  expect(names).toEqual(order.filter((name) => names.includes(name)));
});
