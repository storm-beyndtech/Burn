import {
  type AgentRun,
  type CaseIndex,
  type CaseSource,
  FixtureSource,
  type IndexSnapshot,
  restoreIndex,
} from "@burn/case-model";
import { type CaseStart, flowStart } from "./flow";

export { deskSlice, readRuns, SAMPLE_SEED } from "./desk";

/**
 * The sample case the app opens until a folder can be opened (FolderSource in
 * M16): the launch desk's own wallets, every note of the desk, the transfers between the wallets
 * they name and the transfers they cite. A worker builds it (case.worker.ts), so the page never blocks while it loads.
 */

/** The case, its files, and what the timeline shows beside it: agent runs aren't in the index (ADR-021). */
export interface LoadedCase {
  /** Lists and reads the case's files. */
  source: CaseSource;
  index: CaseIndex;
  runs: AgentRun[];
  /** How it asks to be opened; null for a case that opens as every other does. */
  start: CaseStart | null;
}

/** What the worker posts back. */
export type CaseMessage =
  | {
      type: "loaded";
      snapshot: IndexSnapshot;
      runs: AgentRun[];
      /** Every file's bytes by its path, handed over and not copied. */
      files: Record<string, Uint8Array>;
    }
  | { type: "failed"; message: string };

/** The part of a Worker the loader uses, so tests can stand in for one. */
export interface CaseWorker {
  addEventListener(type: "message", listener: (event: { data: CaseMessage }) => void): void;
  addEventListener(type: "error", listener: (event: { message?: string }) => void): void;
  terminate(): void;
}

export const spawnCaseWorker = (): CaseWorker =>
  new Worker(new URL("./case.worker.ts", import.meta.url), { type: "module" }) as CaseWorker;

/** Builds the sample case in a worker and restores its index here. */
export const loadSampleCase = (spawn: () => CaseWorker = spawnCaseWorker): Promise<LoadedCase> =>
  readCase(spawn(), "the sample case's worker failed");

/** Waits for the case a worker builds, restores its index and lets the worker go. */
export function readCase(worker: CaseWorker, failed: string): Promise<LoadedCase> {
  return new Promise((resolve, reject) => {
    worker.addEventListener("message", ({ data }) => {
      worker.terminate();
      if (data.type === "failed") reject(new Error(data.message));
      else {
        const index = restoreIndex(data.snapshot);
        resolve({
          index,
          runs: data.runs,
          source: new FixtureSource({ files: data.files }),
          start: flowStart(index),
        });
      }
    });
    worker.addEventListener("error", (event) => {
      worker.terminate();
      reject(new Error(event.message || failed));
    });
  });
}
