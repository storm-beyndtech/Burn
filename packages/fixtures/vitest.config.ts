import { configDefaults, defineConfig } from "vitest/config";

// Node tests. The browser tests (*.browser.test.ts) run with vitest.browser.config.ts.
export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, "test/**/*.browser.test.ts"],
  },
});
