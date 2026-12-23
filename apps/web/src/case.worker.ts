import { buildIndex, snapshotIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { type CaseMessage, deskSlice, readRuns, SAMPLE_SEED } from "./case";

/**
 * Generates the launch desk, indexes its own slice and posts the main thread a snapshot of the
 * index with the case's agent runs (BW-06-19). Nothing here runs on the page's thread.
 */
const scope = globalThis as unknown as { postMessage(message: CaseMessage): void };

async function load(): Promise<CaseMessage> {
  try {
    const files = await generateLaunchDesk(SAMPLE_SEED);
    const index = buildIndex(deskSlice(files));
    return { type: "loaded", snapshot: snapshotIndex(index), runs: readRuns(files) };
  } catch (error) {
    return { type: "failed", message: error instanceof Error ? error.message : String(error) };
  }
}

void load().then((message) => scope.postMessage(message));
