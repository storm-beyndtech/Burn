import { defineConfig } from "vitest/config";

// Projections and stores run in node; a test that renders sets `@vitest-environment jsdom`.
export default defineConfig({
  test: {
    include: ["test/**/*.test.{ts,tsx}", "src/**/*.test.{ts,tsx}"],
  },
});
