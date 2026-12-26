import { type CaseWorker, type LoadedCase, readCase } from "./case";

/**
 * Opening a case from this machine, in development only (ADR-046): `/?case=NAME` opens
 * `cases/NAME.json`, which git ignores and only the dev server hands out. The built app has none of
 * this. Opening any folder is FolderSource's job (M16).
 */
export const LOCAL_CASE = /^[a-z0-9][a-z0-9-]*$/;

/** The case the address asks for; null when it asks for none. */
export const askedCase = (search: string) => new URLSearchParams(search).get("case");

export interface LocalCaseWorker extends CaseWorker {
  postMessage(name: string): void;
}

const spawnLocalWorker = (): LocalCaseWorker =>
  new Worker(new URL("./local-case.worker.ts", import.meta.url), {
    type: "module",
  }) as LocalCaseWorker;

/** Reads the case in a worker and restores its index here. */
export async function loadLocalCase(
  name: string,
  spawn: () => LocalCaseWorker = spawnLocalWorker,
): Promise<LoadedCase> {
  if (!LOCAL_CASE.test(name)) throw new Error(`not a case name: ${name}`);
  const worker = spawn();
  const loaded = readCase(worker, "the case's worker failed");
  worker.postMessage(name);
  return loaded;
}
