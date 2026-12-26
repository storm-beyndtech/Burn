import {
  AgentRun,
  buildIndex,
  type CaseFile,
  type CaseIndex,
  type CaseSource,
  FixtureSource,
  type IndexSnapshot,
  restoreIndex,
} from "@burn/case-model";
import { type CaseStart, flowStart } from "./flow";

/**
 * The sample case the app opens until a folder can be opened (FolderSource in
 * M16): the launch desk's own wallets, every note of the desk, the transfers between the wallets
 * they name and the transfers they cite. A worker builds it (case.worker.ts), so the page never blocks while it loads.
 */

/** The launch desk's seed: the one CI generates the fixtures with. */
export const SAMPLE_SEED = 1;

const TRANSFERS = "data/derived/transfers.csv";
const LAUNCHES = "data/derived/desk_coins.json";
const RUNS = "agent-runs.jsonl";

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

/**
 * The desk's own slice of its files: every note, its launch list, and the transfer rows whose source and target
 * are both wallets the notes name, as the index reads them, or whose transaction a note cites: a
 * receipt left out here would show as a gap the case doesn't have. The other rows run through wallets
 * the case never names; the whole desk is the perf harnesses' (BW-06-14, BW-06-16).
 */
export function deskSlice(files: readonly CaseFile[]): CaseFile[] {
  const notes = files.filter((file) => file.path.endsWith(".md"));
  const named = buildIndex(notes);
  const desk = new Set(
    [...(named.nodesByKind.get("wallet") ?? [])].map(
      (id) => (named.graph.getNodeAttributes(id) as { address: string }).address,
    ),
  );
  // With no transfers beside them, every transaction the notes cite is a link to nothing yet.
  const cited = new Set(
    [...(named.nodesByKind.get("unresolved") ?? [])].map(
      (id) => (named.graph.getNodeAttributes(id) as { target: string }).target,
    ),
  );
  const table = files.find((file) => file.path === TRANSFERS);
  const launches = files.filter((file) => file.path === LAUNCHES);
  if (!table) return [...notes, ...launches];
  const [header = "", ...rows] = table.content.trimEnd().split("\n");
  const columns = header.split(",");
  const source = columns.indexOf("source");
  const target = columns.indexOf("target");
  const signature = columns.indexOf("signature");
  if (source < 0 || target < 0 || signature < 0)
    throw new Error(`${TRANSFERS} has no signature, source or target column`);
  const kept = rows.filter((row) => {
    const cells = row.split(",");
    return (
      cited.has(cells[signature] ?? "") ||
      (desk.has(cells[source] ?? "") && desk.has(cells[target] ?? ""))
    );
  });
  return [...notes, ...launches, { path: TRANSFERS, content: `${[header, ...kept].join("\n")}\n` }];
}

/** The case's agent runs, one per line of `agent-runs.jsonl`. */
export function readRuns(files: readonly CaseFile[]): AgentRun[] {
  const log = files.find((file) => file.path === RUNS)?.content ?? "";
  return log
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => AgentRun.parse(JSON.parse(line)));
}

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
