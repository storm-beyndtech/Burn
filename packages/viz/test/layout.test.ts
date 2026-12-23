import { buildIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { beforeAll, describe, expect, it } from "vitest";
import {
  createLayoutClient,
  type LayoutInput,
  type LayoutWorker,
  type Positions,
} from "../src/layout/layout";
import { computeLayout, type LayoutReply, type LayoutRequest } from "../src/layout/layout.worker";
import { projectOperation } from "../src/projections/operation";

/** Runs the worker's code in this thread, a message at a time, as a Worker would. */
function inThread(log: LayoutRequest[] = []): LayoutWorker {
  let listener: ((event: { data: LayoutReply }) => void) | undefined;
  return {
    postMessage(request) {
      log.push(request);
      setTimeout(() => listener?.({ data: computeLayout(request) }), 0);
    },
    addEventListener: (_, handler) => {
      listener = handler;
    },
    terminate: () => {
      listener = undefined;
    },
  };
}

const ring = (count: number, prefix = "n"): LayoutInput => {
  const nodes = Array.from({ length: count }, (_, i) => `${prefix}${i}`);
  return {
    nodes,
    edges: nodes.map((node, i) => [node, nodes[(i + 1) % count] as string] as const),
  };
};

const laidOut = (request: Omit<LayoutRequest, "id">) => {
  const reply = computeLayout({ id: 1, ...request });
  if (reply.type !== "laid-out") throw new Error(reply.message);
  return reply;
};

describe("layout worker", () => {
  it("lays a graph out reproducibly, every node at a finite position", () => {
    const input = ring(40);
    const a = laidOut({ type: "relayout", ...input, kept: {} });
    const b = laidOut({ type: "relayout", ...input, kept: {} });
    expect(a.positions).toEqual(b.positions);
    for (const node of input.nodes) {
      expect(Number.isFinite(a.positions[node]?.x)).toBe(true);
      expect(Number.isFinite(a.positions[node]?.y)).toBe(true);
    }
  });

  it("places new nodes beside their neighbours and leaves kept nodes exactly where they were", () => {
    const base = ring(40);
    const kept = laidOut({ type: "relayout", ...base, kept: {} }).positions;
    const extra = Array.from({ length: 10 }, (_, i) => `new${i}`);
    const input: LayoutInput = {
      nodes: [...base.nodes, ...extra],
      edges: [...base.edges, ...extra.map((node, i) => [node, `n${i * 3}`] as const)],
    };
    const { positions, placed } = laidOut({ type: "place", ...input, kept });
    expect(placed.sort()).toEqual([...extra].sort());
    for (const node of base.nodes) expect(positions[node]).toEqual(kept[node]);
    // A new node starts near the node it links to, not somewhere arbitrary.
    const spread = Math.max(...base.nodes.map((node) => Math.abs(kept[node]?.x ?? 0)));
    for (const [i, node] of extra.entries()) {
      const anchor = kept[`n${i * 3}`] as { x: number; y: number };
      const at = positions[node] as { x: number; y: number };
      expect(Math.hypot(at.x - anchor.x, at.y - anchor.y)).toBeLessThan(spread);
    }
  });

  it("puts a new part with no placed neighbour outside what is placed", () => {
    const base = ring(12);
    const kept = laidOut({ type: "relayout", ...base, kept: {} }).positions;
    const input: LayoutInput = { nodes: [...base.nodes, "lone"], edges: base.edges };
    const { positions } = laidOut({ type: "place", ...input, kept });
    const radius = Math.max(
      ...base.nodes.map((node) => Math.hypot(kept[node]?.x ?? 0, kept[node]?.y ?? 0)),
    );
    const lone = positions.lone as { x: number; y: number };
    expect(Math.hypot(lone.x, lone.y)).toBeGreaterThan(radius * 0.9);
  });
});

describe("layout on the launch-desk fixture", () => {
  let input: LayoutInput;
  beforeAll(async () => {
    const { current } = projectOperation(buildIndex(await generateLaunchDesk(1)));
    const wallets = [...current.entities.values()].filter((entity) => entity.kind === "wallet");
    input = {
      nodes: wallets.map((wallet) => wallet.id),
      edges: [...current.totals.values()].map((total) => [total.from, total.to] as const),
    };
  }, 60_000);

  it("adding ten nodes moves no existing node", () => {
    const kept = laidOut({ type: "relayout", ...input, kept: {} }).positions;
    const extra = Array.from({ length: 10 }, (_, i) => `wallet:solana:new-${i}`);
    const grown: LayoutInput = {
      nodes: [...input.nodes, ...extra],
      edges: [
        ...input.edges,
        ...extra.map((node, i) => [node, input.nodes[i * 50] as string] as const),
      ],
    };
    const { positions } = laidOut({ type: "place", ...grown, kept });
    let moved = 0;
    for (const node of input.nodes) {
      const was = kept[node] as { x: number; y: number };
      const now = positions[node] as { x: number; y: number };
      moved = Math.max(moved, Math.hypot(now.x - was.x, now.y - was.y));
    }
    expect(moved).toBe(0);
    for (const node of extra) expect(Number.isFinite(positions[node]?.x)).toBe(true);
  }, 120_000);
});

describe("layout client", () => {
  it("sends the work to the worker and answers asynchronously", async () => {
    const log: LayoutRequest[] = [];
    const client = createLayoutClient(() => inThread(log));
    const input = ring(10);
    const pending = client.place(input, {});
    expect(log).toHaveLength(1);
    const positions = await pending;
    expect(Object.keys(positions).sort()).toEqual([...input.nodes].sort());
    client.dispose();
  });

  it("names the re-layout and returns the positions that undo it", async () => {
    const client = createLayoutClient(() => inThread());
    const input = ring(10);
    const before: Positions = await client.place(input, {});
    const relayout = await client.relayout(input, before);
    expect(relayout.name).toBe("Re-layout");
    expect(relayout.undo).toEqual(before);
    expect(relayout.undo).not.toBe(before);
    expect(Object.keys(relayout.positions).sort()).toEqual([...input.nodes].sort());
    client.dispose();
  });

  it("rejects what is still waiting when disposed", async () => {
    const client = createLayoutClient(() => ({ ...inThread(), postMessage: () => undefined }));
    const pending = client.place(ring(5), {});
    client.dispose();
    await expect(pending).rejects.toThrow(/disposed/);
  });
});
