import type { IndexReply, IndexRequest } from "@burn/case-model";
import { describe, expect, it } from "vitest";
import { generateLaunchDesk } from "../scripts/generate";

// 08-guardrails, in a real browser: the launch-desk index builds in under 1.5s in a worker, and
// the main thread is never blocked for more than 50ms while it does.
const BUILD_BUDGET_MS = 1_500;

/** The browser pieces this test uses, typed narrowly: the package has no DOM library. */
interface Browser {
  setTimeout(callback: () => void, ms: number): unknown;
  TextEncoder: new () => { encode(text: string): Uint8Array };
  PerformanceObserver: new (
    callback: (list: { getEntries(): { duration: number; startTime: number }[] }) => void,
  ) => { observe(options: { type: "longtask"; buffered: boolean }): void; disconnect(): void };
}
interface IndexWorkerHandle {
  postMessage(request: IndexRequest, transfer: ArrayBuffer[]): void;
  addEventListener(type: "message", listener: (event: { data: IndexReply }) => void): void;
  terminate(): void;
}
const browser = globalThis as unknown as Browser;
const { Worker, URL } = globalThis as unknown as {
  Worker: new (url: object, options: { type: "module" }) => IndexWorkerHandle;
  URL: new (path: string, base: string) => object;
};

describe("the index worker", () => {
  it("builds the launch desk within budget without blocking the main thread", async () => {
    const encoder = new browser.TextEncoder();
    const files = (await generateLaunchDesk(1)).map((file) => ({
      path: file.path,
      bytes: encoder.encode(file.content).buffer as ArrayBuffer,
    }));
    // Vite bundles the worker from this exact form: new Worker(new URL(path, import.meta.url)).
    const worker = new Worker(
      new URL(
        "../../case-model/src/graph/index.worker.ts",
        (import.meta as unknown as { url: string }).url,
      ),
      { type: "module" },
    );
    const longTasks: number[] = [];
    // Preparing 28MB of files is itself a long task; start watching from a fresh, idle task.
    await new Promise<void>((resolve) => browser.setTimeout(resolve, 100));

    const reply = await new Promise<IndexReply>((resolve) => {
      worker.addEventListener("message", (event) => resolve(event.data));
      // Long tasks are only reported over 50ms; watch from the hand-off until the reply.
      const observer = new browser.PerformanceObserver((list) => {
        for (const entry of list.getEntries()) longTasks.push(Math.round(entry.duration));
      });
      observer.observe({ type: "longtask", buffered: false });
      worker.postMessage(
        { type: "build", files },
        files.map((file) => file.bytes),
      );
      worker.addEventListener("message", () => observer.disconnect());
    });
    worker.terminate();

    expect(reply.type, JSON.stringify(reply)).toBe("built");
    if (reply.type !== "built") return;
    expect(reply.nodes).toBeGreaterThan(24_000);
    expect(reply.edges).toBeGreaterThan(115_000);
    // Two hypotheses in ADR-021's old statuses, until BW-04-20 moves the generator to the replay's.
    expect(reply.problems).toBe(2);
    expect(reply.ms, `build took ${reply.ms}ms`).toBeLessThan(BUILD_BUDGET_MS);
    expect(longTasks, "main-thread tasks over 50ms while the worker built").toEqual([]);
  }, 60_000);
});
