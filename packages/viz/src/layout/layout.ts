import type { LayoutReply, LayoutRequest, Point } from "./layout.worker";

export type { Point } from "./layout.worker";

/** Node positions by node id: per-view state, cached per case (BW-06-02), never written to the case. */
export type Positions = Readonly<Record<string, Point>>;

/** What a layout needs from a projection: the nodes, and the links that pull them together. */
export interface LayoutInput {
  nodes: readonly string[];
  /** The links that hold the picture together: a tree for each part (GraphView's backbone). */
  edges: readonly (readonly [string, string])[];
  /** The other links, which only lean. */
  weak?: readonly (readonly [string, string])[];
}

/** The re-layout command's result: a named action and the positions that undo it. */
export interface Relayout {
  name: "Re-layout";
  positions: Positions;
  /** The positions from before, to put back. */
  undo: Positions;
}

export interface LayoutClient {
  /** Places nodes that have no position around kept ones. Kept positions come back unchanged. */
  place(input: LayoutInput, kept: Positions): Promise<Positions>;
  /** Lays every node out again. The only action that moves kept nodes; it returns its undo. */
  relayout(input: LayoutInput, current: Positions): Promise<Relayout>;
  dispose(): void;
}

/** The part of a Worker the client uses, so tests and runtimes without workers can stand in. */
export interface LayoutWorker {
  postMessage(request: LayoutRequest): void;
  addEventListener(type: "message", listener: (event: { data: LayoutReply }) => void): void;
  terminate(): void;
}

/** A module worker running layout.worker.ts: the layout never runs on the main thread. */
export const spawnLayoutWorker = (): LayoutWorker =>
  new Worker(new URL("./layout.worker.ts", import.meta.url), { type: "module" }) as LayoutWorker;

export function createLayoutClient(spawn: () => LayoutWorker = spawnLayoutWorker): LayoutClient {
  let worker: LayoutWorker | undefined;
  let next = 0;
  const pending = new Map<
    number,
    { resolve(positions: Positions): void; reject(error: Error): void }
  >();
  const send = (type: LayoutRequest["type"], input: LayoutInput, kept: Positions) => {
    if (!worker) {
      worker = spawn();
      worker.addEventListener("message", ({ data }) => {
        const waiting = pending.get(data.id);
        if (!waiting) return;
        pending.delete(data.id);
        if (data.type === "laid-out") waiting.resolve(data.positions);
        else waiting.reject(new Error(`layout failed: ${data.message}`));
      });
    }
    const id = ++next;
    const { nodes, edges, weak = [] } = input;
    const request: LayoutRequest = { id, type, nodes, edges, weak, kept };
    return new Promise<Positions>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      worker?.postMessage(request);
    });
  };
  return {
    place: (input, kept) => send("place", input, kept),
    async relayout(input, current) {
      const undo = { ...current };
      const positions = await send("relayout", input, {});
      return { name: "Re-layout", positions, undo };
    },
    dispose() {
      worker?.terminate();
      worker = undefined;
      for (const waiting of pending.values()) waiting.reject(new Error("layout client disposed"));
      pending.clear();
    },
  };
}
