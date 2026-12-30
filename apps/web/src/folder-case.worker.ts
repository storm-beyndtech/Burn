import { buildIndex, snapshotIndex } from "@burn/case-model";
import type { CaseMessage } from "./case";
import { readRuns } from "./desk";
import type { FolderFiles } from "./folder-case";

/** Indexes the files of an opened folder, off the page's thread (folder-case.ts). */
const scope = globalThis as unknown as {
  postMessage(message: CaseMessage): void;
  addEventListener(type: "message", listener: (event: { data: FolderFiles }) => void): void;
};

export function indexFolder(files: FolderFiles): CaseMessage {
  try {
    const decoder = new TextDecoder();
    const read = files.map(([path, bytes]) => ({ path, content: decoder.decode(bytes) }));
    // The folder itself reads its files when they are opened, so none is handed back.
    return {
      type: "loaded",
      snapshot: snapshotIndex(buildIndex(read)),
      runs: readRuns(read),
      files: {},
    };
  } catch (error) {
    return { type: "failed", message: error instanceof Error ? error.message : String(error) };
  }
}

scope.addEventListener("message", ({ data }) => scope.postMessage(indexFolder(data)));
