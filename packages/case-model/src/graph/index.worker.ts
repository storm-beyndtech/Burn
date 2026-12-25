import { createIndexHost, type IndexReply, type IndexRequest } from "./index-host";

/**
 * The index's Web Worker (02-architecture: "Heavy work runs in workers"). The main thread reads
 * the case through its CaseSource and transfers the bytes here; the build runs off the main thread
 * and the index stays in the worker, where the query API (BW-04-14) will answer from it. It listens
 * as it loads, so it is a worker's entry and nothing imports it.
 */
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
