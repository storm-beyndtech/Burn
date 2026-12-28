import { buildIndex, snapshotIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import type { CaseMessage } from "./case";
import { deskSlice, readRuns, SAMPLE_SEED } from "./desk";

/**
 * Generates the launch desk, indexes its own slice and posts the main thread a snapshot of the
 * index with the case's agent runs (BW-06-19) and its files (BW-07-24). Nothing here runs on the
 * page's thread.
 */
const scope = globalThis as unknown as {
  postMessage(message: CaseMessage, transfer?: ArrayBuffer[]): void;
};

async function load() {
  const files = await generateLaunchDesk(SAMPLE_SEED);
  const index = buildIndex(deskSlice(files));
  const encoder = new TextEncoder();
  const bytes = files.map(({ path, content }) => [path, encoder.encode(content)] as const);
  scope.postMessage(
    {
      type: "loaded",
      snapshot: snapshotIndex(index),
      runs: readRuns(files),
      files: Object.fromEntries(bytes),
    },
    bytes.map(([, { buffer }]) => buffer),
  );
}

load().catch((error: unknown) =>
  scope.postMessage({
    type: "failed",
    message: error instanceof Error ? error.message : String(error),
  }),
);
