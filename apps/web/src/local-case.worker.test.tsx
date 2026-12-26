// @vitest-environment node
import type { FlowCase } from "@burn/case-model";
import { build, createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { localCases } from "../vite.config";
import type { CaseMessage } from "./case";
import { type LocalCaseWorker, loadLocalCase } from "./local-case";

// The case's worker as it runs: its own module and all it imports, in a thread with a global scope
// of its own, asking the dev server's own route. A stand-in for it hid that another listener in the
// same worker answered first (BW-12-07).
vi.hoisted(() => {
  const constants = new Proxy({}, { get: () => 0 });
  const scope = globalThis as Record<string, unknown>;
  scope.WebGLRenderingContext ??= constants;
  scope.WebGL2RenderingContext ??= constants;
});

interface Thread {
  on(type: "message", listener: (data: CaseMessage) => void): void;
  on(type: "error", listener: (error: Error) => void): void;
  postMessage(data: unknown): void;
  terminate(): Promise<number>;
}
interface Platform {
  process: {
    getBuiltinModule(id: "node:worker_threads"): {
      Worker: new (code: string, options: { eval: true; workerData: unknown }) => Thread;
    };
    getBuiltinModule(id: "node:fs"): {
      mkdtempSync(prefix: string): string;
      writeFileSync(path: URL, text: string): void;
      rmSync(path: URL, options: { recursive: true }): void;
    };
    getBuiltinModule(id: "node:os"): { tmpdir(): string };
  };
}
const { process } = globalThis as unknown as Platform;
const fs = process.getBuiltinModule("node:fs");
const { Worker: ThreadWorker } = process.getBuiltinModule("node:worker_threads");

/** What a browser gives a worker, and a thread doesn't: a scope to listen on, and an address. */
const SCOPE = `
  const { parentPort, workerData } = require("node:worker_threads");
  globalThis.WorkerGlobalScope = class {};
  globalThis.addEventListener = (type, listener) => {
    if (type === "message") parentPort.on("message", (data) => listener({ data }));
  };
  globalThis.postMessage = (data) => parentPort.postMessage(data);
  const get = globalThis.fetch;
  globalThis.fetch = (path) => get(new URL(path, workerData));
`;

// Synthetic, in the shape a trace is exported in (ADR-046).
const [SOURCE, WALLET] = [`0x${"11".repeat(20)}`, `0x${"33".repeat(20)}`] as const;
const TX = `0x${"01".repeat(32)}`;
const AT = "2026-12-01T00:00:00Z";
const flow: FlowCase = {
  case: { id: "synthetic", title: "Synthetic", scope: "Made up." },
  nodes: [
    { address: SOURCE, role: "coinbase_labelled", label: "Synthetic hot", chains: ["ethereum"] },
    { address: WALLET, role: "cluster", label: "cluster 01", chains: ["ethereum"] },
  ],
  events: [
    {
      id: "E1",
      chain: "ethereum",
      timestamp_utc: AT,
      tx: TX,
      from: SOURCE,
      to: WALLET,
      asset: "USDC",
      amount: "1.0",
      amount_units: "1000000",
    },
  ],
  timeline: [{ kind: "onchain", timestamp_utc: AT, text: "First", tx: TX }],
};

let folder: URL;
let server: ViteDevServer;
let address: string;
let code: string;

beforeAll(async () => {
  const made = fs.mkdtempSync(`${process.getBuiltinModule("node:os").tmpdir()}/burn-cases-`);
  folder = new URL(`file://${made}/`);
  fs.writeFileSync(new URL("a-trace.json", folder), JSON.stringify(flow));
  server = await createServer({
    configFile: false,
    logLevel: "silent",
    plugins: [localCases(folder)],
    optimizeDeps: { noDiscovery: true },
    server: { host: "127.0.0.1", port: 0, hmr: false, ws: false },
  });
  await server.listen();
  address = server.resolvedUrls?.local[0] as string;
  const built = await build({
    configFile: false,
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      lib: {
        // On Windows a URL's path starts with a slash before the drive, which is no path there.
        entry: new URL("./local-case.worker.ts", import.meta.url).pathname.replace(
          /^\/(?=[A-Za-z]:)/,
          "",
        ),
        formats: ["iife"],
        name: "worker",
      },
    },
  });
  const [output] = Array.isArray(built) ? built : [built];
  if (!output || !("output" in output)) throw new Error("the worker didn't build");
  code = output.output[0].code;
}, 60_000);

afterAll(async () => {
  await server?.close();
  if (folder) fs.rmSync(folder, { recursive: true });
});

/** The worker in a thread, with the parts of a Worker the app uses. */
const spawn = (): LocalCaseWorker => {
  const thread = new ThreadWorker(SCOPE + code, { eval: true, workerData: address });
  return {
    addEventListener(type: "message" | "error", listener: (event: never) => void) {
      if (type === "message") thread.on("message", (data) => listener({ data } as never));
      else thread.on("error", ({ message }) => listener({ message } as never));
    },
    postMessage: (name: string) => thread.postMessage(name),
    terminate: () => void thread.terminate(),
  } as LocalCaseWorker;
};

describe("the local case's worker", () => {
  it("opens a case by its link: only the case's own worker answers its name", async () => {
    const { index, source } = await loadLocalCase("a-trace", spawn);
    // The Explorer lists the files the index was read from.
    expect((await source.list()).length).toBeGreaterThan(2);
    expect(index.graph.hasNode(`tx:ethereum:${TX}`)).toBe(true);
    expect(index.nodesByKind.get("wallet")?.size).toBe(2);
  });

  it("says which cases there are when the link has another name", async () => {
    await expect(loadLocalCase("a-trac", spawn)).rejects.toThrow(
      "cases/a-trac.json isn't on this machine. It has: a-trace",
    );
  });
});
