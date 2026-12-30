import { type CaseSource, CaseSourceError, isWindowFile } from "@burn/case-model";
import { type CaseWorker, type LoadedCase, readCase } from "./case";

/** What the worker is handed: each file the graph reads, its bytes moved and not copied. */
export type FolderFiles = [path: string, bytes: Uint8Array][];

export interface FolderCaseWorker extends CaseWorker {
  postMessage(files: FolderFiles, transfer: ArrayBufferLike[]): void;
}

const spawnFolderWorker = (): FolderCaseWorker =>
  new Worker(new URL("./folder-case.worker.ts", import.meta.url), {
    type: "module",
  }) as FolderCaseWorker;

/**
 * Notes, tables and JSON. A bigger one is a raw download: it is listed and opens, unread here. So is
 * a stretch of the chain (ADR-053), which is far more transfers than the case is about.
 */
const MOST_BYTES = 30_000_000;
const forGraph = (path: string, size: number) =>
  /\.(md|csv|jsonl?)$/i.test(path) && size < MOST_BYTES && !isWindowFile(path);
/** Files asked for at a time: enough to keep the disk busy, few enough to hold in memory. */
const AT_ONCE = 8;

/** The folder, and the records read out of its flow files: they open, but the folder has no such file. */
const withRecords = (folder: CaseSource, made: CaseSource): CaseSource => ({
  list: () => folder.list(),
  watch: (listener) => folder.watch(listener),
  read: (path) =>
    folder.read(path).catch((missing: unknown) =>
      made.read(path).catch(() => {
        throw missing;
      }),
    ),
});

/** Opens the case a source holds: a worker builds its index, and the source reads its files. */
export async function loadFolderCase(
  source: CaseSource,
  spawn: () => FolderCaseWorker = spawnFolderWorker,
): Promise<LoadedCase> {
  const wanted = (await source.list()).flatMap((entry) =>
    entry.kind === "file" && forGraph(entry.path, entry.size) ? [entry.path] : [],
  );
  const read = new Map<string, Uint8Array>();
  const waiting = wanted.values();
  const next = async () => {
    for (const path of waiting) {
      try {
        read.set(path, await source.read(path));
      } catch (error) {
        // Gone since it was listed: the case hasn't got it any more.
        if (!(error instanceof CaseSourceError && error.code === "not-found")) throw error;
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, next));
  // In the order they are listed, so the same folder always gives the same case.
  const files = wanted.flatMap((path): FolderFiles => {
    const bytes = read.get(path);
    return bytes ? [[path, bytes]] : [];
  });
  const worker = spawn();
  const loaded = readCase(worker, "the case's worker failed");
  worker.postMessage(
    files,
    files.map(([, bytes]) => bytes.buffer),
  );
  const { source: made, ...rest } = await loaded;
  return { ...rest, source: withRecords(source, made) };
}
