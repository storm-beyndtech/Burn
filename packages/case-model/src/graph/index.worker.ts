import { buildIndex, type CaseIndex } from "./index";

/**
 * The index's Web Worker (02-architecture: "Heavy work runs in workers"). The main thread reads
 * the case through its CaseSource and transfers the bytes here; the build runs off the main thread
 * and the index stays in the worker, where the query API (BW-04-14) will answer from it.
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
          request.files.map((file) => ({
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

interface WorkerScope {
  WorkerGlobalScope?: unknown;
  postMessage(reply: IndexReply): void;
  addEventListener(type: "message", listener: (event: { data: IndexRequest }) => void): void;
}
const scope = globalThis as unknown as WorkerScope;
if (scope.WorkerGlobalScope !== undefined) {
  const host = createIndexHost();
  scope.addEventListener("message", (event) => scope.postMessage(host.handle(event.data)));
}
