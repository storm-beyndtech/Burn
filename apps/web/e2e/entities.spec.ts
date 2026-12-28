import { expect, test } from "@playwright/test";

// BW-09-12: what the case has on the chain, picked from a list, for every view.

test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

test("a wallet found by its job is picked for every view, and a missing name opens its line", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("operation-map")).toHaveAttribute("data-state", "default", {
    timeout: 30_000,
  });
  const item = page.getByTestId("activity-bar").getByRole("button", { name: "entities" });
  await expect(item).toHaveAccessibleName("entities");
  await item.click();
  await expect(page.getByRole("tree")).toBeHidden();
  const list = page.getByTestId("entities");
  await list.getByRole("textbox", { name: "Name, address or job" }).fill("collects");
  const first = list.getByRole("option").first();
  await expect(first).toContainText("Collects");
  const name = (await first.locator("span").first().textContent()) ?? "";
  // Nothing is picked yet, so the map has nothing to bring into view.
  const focus = page.getByRole("button", { name: "Focus the selection" });
  await expect(focus).toBeDisabled();
  await first.click();
  await expect(first).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("inspector")).toContainText(name);
  await expect(focus).toBeEnabled();

  await list.getByRole("button", { name: "Clear" }).click();
  await list.getByRole("button", { name: /^Missing/ }).click();
  const place = list.getByRole("list", { name: "Missing" }).getByRole("button").nth(1);
  const file = (await place.locator("span").first().textContent()) ?? "";
  await place.click();
  await expect(page.locator(".dv-tab:visible", { hasText: file })).toHaveCount(1);
});
