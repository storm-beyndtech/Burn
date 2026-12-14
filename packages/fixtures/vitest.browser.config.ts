import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

// Tests that need a real browser: Web Workers and the main thread's long tasks (08-guardrails).
export default defineConfig({
  test: {
    include: ["test/**/*.browser.test.ts"],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: "chromium" }],
    },
  },
});
