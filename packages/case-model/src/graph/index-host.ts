import { isWindowFile } from "../model/window";
import { buildIndex, type CaseIndex } from "./index";

/**
 * What the index's Web Worker does with a message (index.worker.ts). It is a module of its own
 * because the package exports it: a module that listens as it loads would answer every message sent
 * to any worker that imports the package.
 */
export type IndexRequest = { type: "build"; files: { path: string; bytes: ArrayBuffer }[] };

export type IndexReply =
  | { type: "built"; revision: number; nodes: number; edges: number; problems: number; ms: number }
  | { type: "failed"; revision: number; message: string };

interface Platform {
  performance: { now(): number };
  TextDecoder: new () => { decode(bytes: Uint8Array): string };
}
const platform = globalThis as unknown as Platform;

/** The worker's state and message handling, kept apart from the worker globals so tests can drive it. */
export function createIndexHost() {
  let index: CaseIndex | null = null;
  let revision = 0;
  return {
    get index() {
      return index;
    },
    handle(request: IndexRequest): IndexReply {
      revision++;
      try {
        const started = platform.performance.now();
        const decoder = new platform.TextDecoder();
        index = buildIndex(
          request.files
            .filter((file) => !isWindowFile(file.path))
            .map((file) => ({
              path: file.path,
              content: decoder.decode(new Uint8Array(file.bytes)),
            })),
        );
        return {
          type: "built",
          revision,
          nodes: index.graph.order,
          edges: index.graph.size,
          problems: index.problems.length,
          ms: Math.round(platform.performance.now() - started),
        };
      } catch (error) {
        return {
          type: "failed",
          revision,
          message: error instanceof Error ? error.message : String(error),
        };
      }
    },
  };
}
