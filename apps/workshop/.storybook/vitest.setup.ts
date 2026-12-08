import { afterEach, expect } from "vitest";
import { page } from "vitest/browser";

// Every story that passes its play function and a11y check is compared with its
// committed baseline (ADR-008). A failed story is not screenshotted.
afterEach(async ({ task }) => {
  if (task.result?.state === "fail") return;
  await expect.element(page.elementLocator(document.body)).toMatchScreenshot();
});
