import { buildIndex, type CaseFile, importFlowCase, snapshotIndex } from "@burn/case-model";
import type { CaseMessage } from "./case";
import { readRuns } from "./desk";
import type { FolderFiles } from "./folder-case";

/** Indexes the files of an opened folder, off the page's thread (folder-case.ts). */
const scope = globalThis as unknown as {
  postMessage(message: CaseMessage): void;
  addEventListener(type: "message", listener: (event: { data: FolderFiles }) => void): void;
};

/** A schema lists everything wrong with a file. The first is enough to start on. */
function firstProblem(error: unknown): string {
  const { issues, message } = error as {
    issues?: { path: PropertyKey[]; message: string }[];
    message?: string;
  };
  const [first] = issues ?? [];
  return first ? `${first.path.join(".")}: ${first.message}` : (message ?? String(error));
}

/**
 * The records of a flow file (ADR-046) that a case keeps in `burn/`, each under the file it is from.
 * Any other JSON there is left alone. A flow file that contradicts itself isn't half read: it throws.
 */
function flowRecords({ path, content }: CaseFile): CaseFile[] {
  if (!/^burn\/[^/]+\.json$/i.test(path)) return [];
  let flow: unknown;
  try {
    flow = JSON.parse(content);
  } catch (error) {
    throw new Error(`${path} isn't JSON: ${error instanceof Error ? error.message : error}`);
  }
  const parts = (flow ?? {}) as Record<string, unknown>;
  if (!(parts.case && Array.isArray(parts.nodes) && Array.isArray(parts.events))) return [];
  const folder = path.replace(/\.json$/i, "");
  try {
    return importFlowCase(flow).map((file) => ({ ...file, path: `${folder}/${file.path}` }));
  } catch (error) {
    throw new Error(`${path} can't be read as a flow: ${firstProblem(error)}`);
  }
}

export function indexFolder(files: FolderFiles): CaseMessage {
  try {
    const decoder = new TextDecoder();
    const read = files.map(([path, bytes]) => ({ path, content: decoder.decode(bytes) }));
    const records = read.flatMap(flowRecords);
    const encoder = new TextEncoder();
    // The folder itself reads its files when they are opened. Only what was made here is handed back.
    return {
      type: "loaded",
      snapshot: snapshotIndex(buildIndex([...read, ...records])),
      runs: readRuns(read),
      files: Object.fromEntries(records.map((file) => [file.path, encoder.encode(file.content)])),
    };
  } catch (error) {
    return { type: "failed", message: error instanceof Error ? error.message : String(error) };
  }
}

scope.addEventListener("message", ({ data }) => scope.postMessage(indexFolder(data)));
