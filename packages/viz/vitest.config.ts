import { defineConfig } from "vitest/config";

// Projections and stores run in node; a test that renders sets `@vitest-environment jsdom`.
export default defineConfig({
  test: {
    include: ["test/**/*.test.{ts,tsx}", "src/**/*.test.{ts,tsx}"],
    // Several files build the launch-desk index; on a busy machine that takes a while. How fast
    // the projections are is the benchmarks' job (bench/), not these tests'.
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
