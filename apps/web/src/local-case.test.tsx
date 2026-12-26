import { buildIndex, type FlowCase, importFlowCase, snapshotIndex } from "@burn/case-model";
import { describe, expect, it, vi } from "vitest";
import type { CaseMessage } from "./case";
import { flowStart } from "./flow";
import { askedCase, type LocalCaseWorker, loadLocalCase } from "./local-case";

// jsdom has no WebGL, and sigma reads WebGL's constants as viz loads. Nothing is drawn here.
vi.hoisted(() => {
  const constants = new Proxy({}, { get: () => 0 });
  const scope = globalThis as Record<string, unknown>;
  scope.WebGLRenderingContext ??= constants;
  scope.WebGL2RenderingContext ??= constants;
});

// Synthetic, in the shape a trace is exported in (ADR-046).
const [SOURCE, WALLET] = [`0x${"11".repeat(20)}`, `0x${"33".repeat(20)}`] as const;
const tx = (byte: string) => `0x${byte.repeat(32)}`;
const [FROM, TO] = ["2026-12-01T00:00:00Z", "2026-12-02T00:00:00Z"] as const;
const moved = (id: string, at: string, hash: string): FlowCase["events"][number] => ({
  id,
  chain: "ethereum",
  timestamp_utc: at,
  tx: hash,
  from: SOURCE,
  to: WALLET,
  asset: "USDC",
  amount: "1.0",
  amount_units: "1000000",
});
const flow: FlowCase = {
  case: { id: "synthetic", title: "Synthetic", scope: "Made up." },
  nodes: [
    { address: SOURCE, role: "coinbase_labelled", label: "Synthetic hot", chains: ["ethereum"] },
    { address: WALLET, role: "cluster", label: "cluster 01", chains: ["ethereum"] },
  ],
  events: [moved("E1", FROM, tx("01")), moved("E2", TO, tx("02"))],
  timeline: [
    { kind: "onchain", timestamp_utc: FROM, text: "First", tx: tx("01") },
    { kind: "onchain", timestamp_utc: TO, text: "Last", tx: tx("02") },
  ],
};
const index = buildIndex(importFlowCase(flow));

/** A worker that answers what it is asked with one message. */
const answering = (answer: CaseMessage) => {
  const listeners: ((event: { data: CaseMessage }) => void)[] = [];
  const postMessage = vi.fn((_name: string) => {
    for (const listener of listeners) listener({ data: answer });
  });
  const worker = {
    addEventListener: (type: string, listener: never) => {
      if (type === "message") listeners.push(listener);
    },
    postMessage,
    terminate: vi.fn(),
  };
  return worker as unknown as LocalCaseWorker & typeof worker;
};

describe("a case from this machine", () => {
  it("is asked for by the address", () => {
    expect(askedCase("")).toBeNull();
    expect(askedCase("?case=a-trace")).toBe("a-trace");
  });

  it("opens on its wallets, over the time between its milestones", async () => {
    const worker = answering({
      type: "loaded",
      snapshot: snapshotIndex(index),
      runs: [],
      files: {},
    });
    const { start } = await loadLocalCase("a-trace", () => worker);
    expect(worker.postMessage).toHaveBeenCalledWith("a-trace");
    expect(worker.terminate).toHaveBeenCalled();
    expect(start?.window).toEqual([Date.parse(FROM), Date.parse(TO)]);
    expect(start?.graph.filters.nodeKinds).toEqual(["wallet"]);
    const place = (address: string) => start?.graph.positions[`wallet:ethereum:${address}`];
    expect(place(WALLET)?.x).toBeGreaterThan(place(SOURCE)?.x as number);
  });

  it("says why it can't be opened, and takes no path for a name", async () => {
    const worker = answering({ type: "failed", message: "cases/x.json isn't on this machine" });
    await expect(loadLocalCase("x", () => worker)).rejects.toThrow("isn't on this machine");
    const spawn = vi.fn();
    await expect(loadLocalCase("../secrets", spawn)).rejects.toThrow("not a case name");
    expect(spawn).not.toHaveBeenCalled();
  });

  it("leaves every other case to open as it always has", () => {
    expect(flowStart(buildIndex([{ path: "notes/a.md", content: "# A\n" }]))).toBeNull();
  });
});
