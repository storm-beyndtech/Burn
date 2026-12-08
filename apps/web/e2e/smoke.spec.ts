import { expect, test } from "@playwright/test";

test("renders the workstation without browser errors", async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });
  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  await page.goto("/");
  await expect(page.getByTestId("frame")).toBeVisible();
  await expect(page.getByRole("banner")).toHaveText("Burn Workstation");
  await expect(page.getByRole("main")).toBeVisible();
  await page.waitForLoadState("networkidle");

  expect(consoleErrors, "browser console errors").toEqual([]);
  expect(pageErrors, "uncaught browser errors").toEqual([]);
});
