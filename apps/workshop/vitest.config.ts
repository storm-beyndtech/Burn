import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

// A story file's directory relative to the repo root. Vitest's root is apps/workshop, so
// package stories arrive as ../../packages/<name>/src/... and workshop stories as src/...
const fromRepoRoot = (testFileDirectory: string) => {
  const directory = testFileDirectory.replaceAll("\\", "/");
  return directory.startsWith("../../") ? directory.slice(6) : `apps/workshop/${directory}`;
};

// A view's first story builds the launch desk, and its play waits up to 20s for the canvas: on a
// busy machine the browser's default of 15s failed stories that were only slow.
const testTimeout = 90_000;

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [storybookTest({ configDir: ".storybook" })],
        test: {
          name: "storybook",
          testTimeout,
          // Baselines are written through the test API. addon-vitest turns writes off unless asked;
          // the API stays on localhost and command execution stays off.
          api: { allowWrite: true, allowExec: false },
          setupFiles: ["./.storybook/vitest.setup.ts"],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            // Component tickets snapshot at 1x and 2x (11-task-catalog).
            instances: [
              { browser: "chromium", name: "chromium" },
              {
                browser: "chromium",
                name: "chromium@2x",
                provider: playwright({ contextOptions: { deviceScaleFactor: 2 } }),
              },
            ],
            expect: {
              toMatchScreenshot: {
                // How long a busy machine may take to draw the same frame twice; the comparison is as strict.
                timeout: 20_000,
                // 13-contributing: a diff over 0.1% of the story's pixels fails.
                comparatorName: "pixelmatch",
                comparatorOptions: { allowedMismatchedPixelRatio: 0.001 },
                // Baselines: __vis__/<platform>/<story directory from the repo root>/<file>/<story>[@2x].
                // CI compares against linux; baselines for other platforms stay local and untracked.
                resolveScreenshotPath: (data) =>
                  `${data.root}/__vis__/${data.platform}/${fromRepoRoot(data.testFileDirectory)}/${data.testFileName}/${data.arg}${data.project.name.endsWith("@2x") ? "@2x" : ""}${data.ext}`,
              },
            },
          },
        },
      },
      {
        // BW-03-06: the theme coverage spec renders the AllStates stories itself, once.
        test: {
          name: "theme-coverage",
          testTimeout,
          include: ["test/**/*.spec.ts"],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: "chromium", name: "theme-coverage" }],
          },
        },
      },
    ],
  },
});
