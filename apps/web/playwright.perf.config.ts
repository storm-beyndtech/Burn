import { defineConfig } from "@playwright/test";

/**
 * The perf harnesses (BW-06-14, BW-06-16): e2e/perf on the perf page, built with
 * `pnpm build:perf`. Each spec writes its numbers to test-results/perf; see e2e/perf/README.md.
 */
const { env } = (globalThis as unknown as { process: { env: Record<string, string | undefined> } })
  .process;

export default defineConfig({
  testDir: "./e2e/perf",
  testMatch: "**/*.perf.ts",
  outputDir: "./test-results/perf-runs",
  forbidOnly: true,
  workers: 1,
  retries: 0,
  timeout: 900_000,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4174",
    browserName: "chromium",
    viewport: { width: 1440, height: 900 },
    colorScheme: "dark",
    // PERF_GPU names an ANGLE backend (d3d11, metal, vulkan) to draw on the machine's GPU; without
    // it Chromium draws in software, as on CI's runners (e2e/perf/README.md).
    ...(env.PERF_GPU && {
      launchOptions: {
        args: [`--use-angle=${env.PERF_GPU}`, "--ignore-gpu-blocklist", "--enable-gpu"],
      },
    }),
  },
  webServer: {
    command: "pnpm exec vite preview --mode perf --host 127.0.0.1 --port 4174 --strictPort",
    url: "http://127.0.0.1:4174/perf.html",
    reuseExistingServer: false,
  },
});
