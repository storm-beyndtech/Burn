import { defineConfig } from "@playwright/test";

// BW-03-10: reference captures of the pinned replay (ADR-027). Not part of CI: it needs the
// replay running locally (README). `--update-snapshots=all` writes the references; a plain run
// checks that the replay still reproduces every one within the visual-test threshold.
export default defineConfig({
  testDir: ".",
  outputDir: "./test-results",
  forbidOnly: true,
  workers: 1,
  retries: 0,
  reporter: "list",
  // apps/workshop/__reference__/<inventory row>/<theme>-<width>.png
  snapshotPathTemplate: "../../apps/workshop/__reference__/{arg}{ext}",
  expect: {
    // 13-contributing: a diff over 0.1% of the pixels fails.
    toHaveScreenshot: { maxDiffPixelRatio: 0.001, animations: "disabled", caret: "hide" },
  },
  use: {
    // The replay study's proxy: the pinned replay with the Burn appearance layer (README).
    baseURL: "http://127.0.0.1:4619",
    browserName: "chromium",
    reducedMotion: "reduce",
    colorScheme: "dark",
  },
});
