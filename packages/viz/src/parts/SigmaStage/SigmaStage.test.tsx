// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { builtinThemes, sigmaSkin } from "@burn/themes";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import Graph from "graphology";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSelectionStore, type SelectionStore } from "../../store/selection";
import { nearestInDirection, nextNode, selectMode } from "./keyboard";
import { hiddenBy, inkOf, rgba } from "./looks";
import { createMask, Slots } from "./mask";
import { createPalette, type Palette } from "./palette";
import {
  inOnePass,
  MARK_SLICE,
  markItems,
  ONE_PASS_CHANGES,
  REPAINT_SLICE,
  repaint,
  SETTLE_MS,
  type SigmaStage,
  type SigmaStyles,
  START_QUIET_MS,
  type StageFlags,
  type StageScene,
  syncGraph,
  useSigmaStage,
  whenFlag,
} from "./useSigmaStage";

// jsdom has no WebGL: a stand-in records what the stage hands sigma.
type Handler = (payload: unknown) => void;
const sigmas = vi.hoisted(() => [] as FakeSigma[]);
interface FakeSigma {
  graph: Graph;
  styles: unknown;
  primitives: unknown;
  settings: Record<string, unknown>;
  handlers: Map<string, Handler>;
  killed: boolean;
  camera: { animate: ReturnType<typeof vi.fn> };
  setStyles: ReturnType<typeof vi.fn>;
  setNodesState: ReturnType<typeof vi.fn>;
  setEdgesState: ReturnType<typeof vi.fn>;
  refresh: ReturnType<typeof vi.fn>;
  labels: Set<string>;
  nodeStates: Map<string, Record<string, boolean>>;
  edgeStates: Map<string, Record<string, boolean>>;
}
vi.mock("sigma", () => ({
  default: class {
    graph: unknown;
    styles: unknown;
    primitives: unknown;
    settings: unknown;
    handlers = new Map<string, Handler>();
    killed = false;
    camera = {
      getState: () => ({ x: 0.5, y: 0.5, ratio: 1, angle: 0 }),
      animate: vi.fn(async () => {}),
      getBoundedRatio: (ratio: number) => ratio,
    };
    setStyles = vi.fn((styles: unknown) => {
      this.styles = styles;
    });
    refresh = vi.fn();
    scheduleRender() {}
    getCustomBBox() {
      return null;
    }
    getBBox() {
      return { x: [0, 1], y: [0, 1] };
    }
    setCustomBBox() {}
    setGraph(graph: unknown) {
      this.graph = graph;
    }
    setSetting(key: string, value: unknown) {
      (this.settings as Record<string, unknown>)[key] = value;
    }
    labels = new Set<string>();
    getNodeDisplayedLabels() {
      return this.labels;
    }
    nodeStates = new Map<string, Record<string, boolean>>();
    edgeStates = new Map<string, Record<string, boolean>>();
    setNodesState = vi.fn((ids: string[], state: Record<string, boolean>) => {
      for (const id of ids) this.nodeStates.set(id, { ...this.nodeStates.get(id), ...state });
    });
    setEdgesState = vi.fn((ids: string[], state: Record<string, boolean>) => {
      for (const id of ids) this.edgeStates.set(id, { ...this.edgeStates.get(id), ...state });
    });
    constructor(
      graph: unknown,
      _container: HTMLElement,
      options: { styles: unknown; settings: unknown; primitives: unknown },
    ) {
      this.graph = graph;
      this.styles = options.styles;
      this.settings = options.settings;
      this.primitives = options.primitives;
      sigmas.push(this as unknown as FakeSigma);
    }
    on(event: string, handler: Handler) {
      this.handlers.set(event, handler);
    }
    off(event: string) {
      this.handlers.delete(event);
    }
    kill() {
      this.killed = true;
    }
    getCamera() {
      return this.camera;
    }
    graphToFramedGraph(point: { x: number; y: number }) {
      return point;
    }
    graphToViewport(point: { x: number; y: number }) {
      return { x: point.x * 10, y: point.y * 10 };
    }
    getDimensions() {
      return { width: 400, height: 300 };
    }
    captor = { draggedEvents: 0 };
    getMouseCaptor() {
      return this.captor;
    }
  },
}));

afterEach(() => {
  cleanup();
  sigmas.length = 0;
});

const skin = sigmaSkin(builtinThemes[0] as (typeof builtinThemes)[number]);
type Node = { id: string; x: number; y: number; label: string };
type Edge = { id: string; from: string; to: string; weight: number };
const node = (id: string, x: number, y: number): Node => ({ id, x, y, label: id.toUpperCase() });
// Viewport is 400 by 300 and graphToViewport multiplies by ten, so the middle is (20, 15).
const scene: StageScene<Node, Edge> = {
  nodes: [node("a", 20, 15), node("b", 30, 15), node("c", 20, 25), node("d", 5, 15)],
  edges: [
    { id: "ab", from: "a", to: "b", weight: 1 },
    { id: "ac", from: "a", to: "c", weight: 2 },
  ],
};
const styles = { nodes: { color: "#fff" }, edges: { color: "#888" } } as unknown as SigmaStyles;
const styleValue = (declaration: unknown, group: "nodes" | "edges", key: string) =>
  (declaration as Record<string, Record<string, unknown>>)[group]?.[key];
/** Flags by bit: "far" for nodes right of `edge`, "heavy" for edges heavier than `weight`. */
const flagsFrom = (edge: number, weight: number) => ({
  nodes: { names: ["far"], of: (attributes: Node) => (attributes.x > edge ? 1 : 0) },
  edges: { names: ["heavy"], of: (attributes: Edge) => (attributes.weight > weight ? 1 : 0) },
});

interface StageProps {
  scene: StageScene<Node, Edge> | null;
  styles?: SigmaStyles;
  flags?: { nodes: StageFlags<Node>; edges: StageFlags<Edge> };
  paused?: boolean;
  palette?: Palette;
  store: SelectionStore;
  holder: { stage?: SigmaStage<Node, Edge> };
}
function Stage({
  scene: drawn,
  styles: look = styles,
  flags,
  paused,
  palette,
  store,
  holder,
}: StageProps) {
  const stage = useSigmaStage<Node, Edge>({
    scene: drawn,
    styles: look,
    ...(flags && { nodeFlags: flags.nodes, edgeFlags: flags.edges }),
    ...(paused !== undefined && { paused }),
    ...(palette && { palette }),
    primitives: { edges: { paths: [] } } as never,
    skin,
    store,
    describe: (id) =>
      drawn?.nodes.some((one) => one.id === id) ? `${id.toUpperCase()}, node` : null,
  });
  holder.stage = stage;
  return (
    <div>
      <div
        ref={stage.container}
        data-testid="stage"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the canvas is the keyboard's stop, as in the views
        tabIndex={0}
        role="application"
        aria-label="Stage"
        onKeyDown={stage.onKey}
      />
      <span ref={stage.spoken} data-testid="spoken" />
      {stage.tip && <span data-testid="tip">{stage.tip.id}</span>}
    </div>
  );
}

function setup(drawn: StageScene<Node, Edge> | null = scene, paused = false) {
  const store = createSelectionStore();
  const holder: { stage?: SigmaStage<Node, Edge> } = {};
  const view = render(<Stage scene={drawn} paused={paused} store={store} holder={holder} />);
  const rerender = (next: Partial<Omit<StageProps, "store" | "holder">>) =>
    view.rerender(
      <Stage
        scene={next.scene === undefined ? drawn : next.scene}
        styles={next.styles ?? styles}
        {...(next.flags && { flags: next.flags })}
        {...(next.paused !== undefined && { paused: next.paused })}
        store={store}
        holder={holder}
      />,
    );
  return { store, holder, view, rerender };
}
const started = async () => {
  await waitFor(() => expect(sigmas).toHaveLength(1));
  const sigma = sigmas[0] as FakeSigma;
  await waitFor(() => expect(sigma.handlers.has("enterNode")).toBe(true));
  return sigma;
};

describe("SigmaStage", () => {
  describe("starting sigma", () => {
    it("waits for the label font before it starts", async () => {
      let loaded = () => {};
      const load = vi.fn(() => new Promise<unknown[]>((resolve) => (loaded = () => resolve([]))));
      Object.defineProperty(document, "fonts", { value: { load }, configurable: true });
      try {
        setup();
        await waitFor(() =>
          expect(load).toHaveBeenCalledWith(`${skin.label.size}px ${skin.label.font}`),
        );
        expect(sigmas).toHaveLength(0);
        await act(async () => loaded());
        await started();
      } finally {
        Reflect.deleteProperty(document, "fonts");
      }
    });

    it("waits for nodes, then starts once with the view's styles, primitives and settings", async () => {
      const { rerender } = setup(null);
      await act(async () => {});
      expect(sigmas).toHaveLength(0);
      rerender({ scene });
      const sigma = await started();
      expect(styleValue(sigma.styles, "nodes", "color")).toBe("#fff");
      expect(styleValue(sigma.styles, "edges", "color")).toBe("#888");
      expect(sigma.primitives).toEqual({ edges: { paths: [] } });
      expect(sigma.settings).toMatchObject({ autoRescale: "once", gestureTarget: "graph" });
      rerender({ scene: { ...scene, nodes: [...scene.nodes, node("e", 1, 1)] } });
      await waitFor(() => expect(sigma.graph.hasNode("e")).toBe(true));
      expect(sigmas).toHaveLength(1);
    });

    it("hides names while a crowded graph moves, and only then", async () => {
      const crowd = {
        nodes: scene.nodes,
        edges: Array.from({ length: 4_001 }, (_, i) => ({
          id: `e${i}`,
          from: "a",
          to: "b",
          weight: 1,
        })),
      };
      const { rerender } = setup(crowd);
      const sigma = await started();
      expect(sigma.settings.hideLabelsOnMove).toBe(true);
      rerender({ scene });
      await waitFor(() => expect(sigma.settings.hideLabelsOnMove).toBe(false));
      rerender({ scene: crowd });
      await waitFor(() => expect(sigma.settings.hideLabelsOnMove).toBe(true));
    });

    it("kills sigma when the view goes", async () => {
      const { view } = setup();
      const sigma = await started();
      view.unmount();
      expect(sigma.killed).toBe(true);
    });
  });

  describe("keeping the graph in step", () => {
    it("drops what left, replaces what stayed and adds what came, in the same graph", async () => {
      const { rerender, holder } = setup();
      const sigma = await started();
      const graph = holder.stage?.graph;
      rerender({
        scene: {
          nodes: [node("a", 1, 1), node("b", 30, 15), node("e", 9, 9)],
          edges: [
            { id: "ab", from: "a", to: "b", weight: 7 },
            { id: "be", from: "b", to: "e", weight: 1 },
          ],
        },
      });
      await waitFor(() => expect(sigma.graph.hasNode("e")).toBe(true));
      expect(holder.stage?.graph).toBe(graph);
      expect(sigma.graph.nodes()).toEqual(["a", "b", "e"]);
      expect(sigma.graph.getNodeAttributes("a")).toMatchObject({ x: 1, y: 1 });
      expect(sigma.graph.edges()).toEqual(["ab", "be"]);
      expect(sigma.graph.getEdgeAttributes("ab")).toMatchObject({ weight: 7 });
    });

    it("clears the graph when the scene goes, and keeps sigma", async () => {
      const { rerender } = setup();
      const sigma = await started();
      rerender({ scene: null });
      await waitFor(() => expect(sigma.graph.order).toBe(0));
      expect(sigma.killed).toBe(false);
    });

    it("leaves a node or an edge whose attributes didn't change alone", () => {
      const graph = new Graph<Node, Edge>({ multi: true });
      const drawn = () => ({
        nodes: [node("a", 0, 0), node("b", 1, 1)],
        edges: [{ id: "ab", from: "a", to: "b", weight: 1 }],
      });
      syncGraph(graph, drawn());
      const updates: string[] = [];
      graph.on("nodeAttributesUpdated", ({ key }) => updates.push(key));
      graph.on("edgeAttributesUpdated", ({ key }) => updates.push(key));
      syncGraph(graph, drawn());
      expect(updates).toEqual([]);
      const moved = drawn();
      moved.nodes[1] = node("b", 2, 2);
      syncGraph(graph, moved);
      expect(updates).toEqual(["b"]);
    });

    it("syncs a multigraph by edge id, so two links between one pair stay two", () => {
      const graph = new Graph<Node, Edge>({ multi: true });
      syncGraph(graph, {
        nodes: [node("a", 0, 0), node("b", 1, 1)],
        edges: [
          { id: "one", from: "a", to: "b", weight: 1 },
          { id: "two", from: "a", to: "b", weight: 2 },
        ],
      });
      expect(graph.size).toBe(2);
      const synced = syncGraph(graph, { nodes: [node("a", 0, 0)], edges: [] });
      expect(synced).toEqual({ goneNodes: ["b"], goneEdges: ["one", "two"], onePass: false });
      expect(graph.order).toBe(1);
      expect(graph.size).toBe(0);
    });

    // BW-06-24: a scene that is mostly new is drawn once, not item by item.
    const chain = (count: number, from = 0) => ({
      nodes: Array.from({ length: count }, (_, i) => node(`n${from + i}`, i, i)),
      edges: Array.from({ length: count - 1 }, (_, i) => ({
        id: `e${from + i}`,
        from: `n${from + i}`,
        to: `n${from + i + 1}`,
        weight: 1,
      })),
    });

    it("applies a change past ONE_PASS_CHANGES, when more changes than stays, in one pass", () => {
      const graph = new Graph<Node, Edge>({ multi: true });
      syncGraph(graph, chain(ONE_PASS_CHANGES));
      const onePass = vi.fn((apply: () => void) => apply());
      const local = chain(10);
      const synced = syncGraph(graph, local, onePass);
      expect(onePass).toHaveBeenCalledTimes(1);
      expect(synced.onePass).toBe(true);
      expect(graph.nodes()).toEqual(local.nodes.map((item) => item.id));
      expect(graph.edges()).toEqual(local.edges.map((item) => item.id));
    });

    it("keeps a small change, or one that leaves most in place, item by item", () => {
      const graph = new Graph<Node, Edge>({ multi: true });
      const big = chain(3 * ONE_PASS_CHANGES);
      syncGraph(graph, big);
      const onePass = vi.fn((apply: () => void) => apply());
      // A thousand more: under ONE_PASS_CHANGES.
      const more = chain(1_000, 10_000).nodes;
      syncGraph(graph, { nodes: [...big.nodes, ...more], edges: big.edges }, onePass);
      // Three thousand more again: past it, but far more of the graph stays.
      const most = chain(3_000, 20_000).nodes;
      syncGraph(graph, { nodes: [...big.nodes, ...more, ...most], edges: big.edges }, onePass);
      expect(onePass).not.toHaveBeenCalled();
      expect(graph.order).toBe(3 * ONE_PASS_CHANGES + 4_000);
    });

    it("draws a change in one pass with sigma let go, and the framing pinned", () => {
      const graph = new Graph<Node, Edge>({ multi: true });
      syncGraph(graph, chain(3));
      const calls: string[] = [];
      let drawing: Graph = graph;
      let bbox: unknown = null;
      const sigma = {
        getBBox: () => ({ x: [0, 2], y: [0, 2] }),
        getCustomBBox: () => bbox,
        setCustomBBox: (next: unknown) => {
          bbox = next;
          calls.push("pin");
        },
        setGraph: (next: Graph) => {
          drawing = next;
          calls.push(next === graph ? "take back" : "let go");
        },
      };
      inOnePass(sigma as never, graph as never, () => {
        expect(drawing).not.toBe(graph);
        graph.dropNode("n0");
        calls.push("apply");
      });
      expect(calls).toEqual(["pin", "let go", "apply", "take back"]);
      expect(bbox).toEqual({ x: [0, 2], y: [0, 2] });
      expect(drawing).toBe(graph);
    });
  });

  describe("restyling", () => {
    const darker = { nodes: { color: "#000" }, edges: { color: "#444" } } as unknown as SigmaStyles;

    it("installs new styles whole, once, and keeps sigma", async () => {
      const { rerender } = setup();
      const sigma = await started();
      sigma.setStyles.mockClear();
      rerender({ styles });
      expect(sigma.setStyles).not.toHaveBeenCalled();
      rerender({ styles: darker });
      expect(sigma.setStyles).toHaveBeenCalledTimes(1);
      expect(styleValue(sigma.styles, "nodes", "color")).toBe("#000");
      expect(sigmas).toHaveLength(1);
    });

    it("draws once as a drag ends, before sigma can rebuild the whole graph for its labels", async () => {
      setup();
      const sigma = await started();
      const { captor } = sigma as unknown as { captor: { draggedEvents: number } };
      const drawn = vi.spyOn(sigma as unknown as { scheduleRender(): void }, "scheduleRender");
      captor.draggedEvents = 12;
      window.dispatchEvent(new Event("pointerup"));
      // sigma asks the same way, right after.
      const seen = await new Promise<number>((resolve) => {
        setTimeout(() => resolve(captor.draggedEvents), 0);
      });
      expect(seen).toBe(0);
      expect(drawn).toHaveBeenCalledTimes(1);
      window.dispatchEvent(new Event("pointerup"));
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(drawn).toHaveBeenCalledTimes(1);
    });

    it("starts behind another tab only once the analyst is still, or when it shows", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      try {
        setup(scene, true);
        await act(async () => {});
        act(() => void vi.advanceTimersByTime(START_QUIET_MS - 1));
        window.dispatchEvent(new Event("pointermove"));
        act(() => void vi.advanceTimersByTime(START_QUIET_MS - 1));
        expect(sigmas).toHaveLength(0);
        act(() => void vi.advanceTimersByTime(1));
        expect(sigmas).toHaveLength(1);
        cleanup();
        sigmas.length = 0;
        const again = setup(scene, true);
        await act(async () => {});
        expect(sigmas).toHaveLength(0);
        again.rerender({ paused: false });
        expect(sigmas).toHaveLength(1);
      } finally {
        vi.useRealTimers();
      }
    });

    it("holds new styles while paused, and installs the latest when it shows", async () => {
      const { rerender } = setup();
      const sigma = await started();
      sigma.setStyles.mockClear();
      rerender({ styles: darker, paused: true });
      rerender({ styles: { ...darker } as SigmaStyles, paused: true });
      expect(sigma.setStyles).not.toHaveBeenCalled();
      const latest = { ...darker } as SigmaStyles;
      rerender({ styles: latest, paused: false });
      expect(sigma.setStyles).toHaveBeenCalledTimes(1);
      expect(sigma.styles).toBe(latest);
    });

    it("writes a state rule as sigma reads it", () => {
      const rule = whenFlag("hot", { size: 3 }) as Record<string, unknown>;
      expect(rule.whenState).toBe("hot");
      expect(rule.then).toEqual({ size: 3 });
    });
  });

  // BW-06-29: a theme switch reads labels again, and no other item.
  describe("repainting", () => {
    function setupRepaint(nodes: number) {
      const graph = new Graph();
      for (let at = 0; at < nodes; at++) graph.addNode(`n${at}`);
      const refresh = vi.fn();
      const sigma = { refresh, getNodeDisplayedLabels: () => new Set(["n3", "gone"]) };
      const frames: FrameRequestCallback[] = [];
      vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((frame) =>
        frames.push(frame),
      );
      const cancel = vi.spyOn(globalThis, "cancelAnimationFrame").mockImplementation(() => {});
      const read = () =>
        refresh.mock.calls.map(([{ partialGraph }]) => partialGraph.nodes as string[]);
      return { graph, sigma: sigma as never, refresh, frames, cancel, read };
    }
    afterEach(() => vi.restoreAllMocks());

    it("reads the labels on screen at once, then the rest a slice a frame", () => {
      const { graph, sigma, refresh, frames, read } = setupRepaint(REPAINT_SLICE + 10);
      const done = vi.fn();
      repaint(sigma, graph, done);
      expect(read()).toEqual([["n3"]]);
      expect(refresh.mock.calls[0]?.[0]).toMatchObject({ skipIndexation: true, schedule: true });
      frames[0]?.(0);
      expect(read()[1]).toHaveLength(REPAINT_SLICE);
      expect(done).not.toHaveBeenCalled();
      frames[1]?.(0);
      expect(new Set(read().flat()).size).toBe(REPAINT_SLICE + 10);
      expect(done).toHaveBeenCalledTimes(1);
    });

    it("stops when told, and skips a node that left meanwhile", () => {
      const { graph, sigma, frames, cancel, read } = setupRepaint(5);
      const stop = repaint(sigma, graph, () => {});
      graph.dropNode("n4");
      frames[0]?.(0);
      expect(read()[1]).toEqual(["n0", "n1", "n2"]);
      stop();
      expect(cancel).toHaveBeenCalled();
    });

    it("keeps each name's code and writes the colours in place", () => {
      const palette = createPalette({ a: "#ff0000", b: "#00ff00" });
      const { labels } = palette;
      const code = palette.code("b");
      palette.paint({ a: "#000000", b: "#0000ff" });
      expect(palette.code("b")).toBe(code);
      expect(palette.labels).toBe(labels);
      expect(labels.b).toBe("#0000ff");
      expect(inkOf({ nodes: { layers: [palette.nodeLayer] } }, code)).toBe(rgba("#0000ff"));
      expect(() => palette.code("c")).toThrow("no c");
      expect(() => palette.paint({ a: "#000000" })).toThrow("no b");
    });
  });

  // BW-06-29: a filter hides through the masks, and sigma keeps what it holds.
  describe("filtering", () => {
    const whole = {};
    const part = (ids: string[], look: Partial<Node> = {}): StageScene<Node, Edge> => ({
      whole,
      nodes: scene.nodes.filter(({ id }) => ids.includes(id)).map((one) => ({ ...one, ...look })),
      edges: scene.edges.filter(({ from, to }) => ids.includes(from) && ids.includes(to)),
    });
    const all = ["a", "b", "c", "d"];

    async function setupFilter() {
      const palette = createPalette({ a: "#ff0000" });
      const store = createSelectionStore();
      const holder: { stage?: SigmaStage<Node, Edge> } = {};
      const stage = (drawn: StageScene<Node, Edge>) => (
        <Stage scene={drawn} palette={palette} store={store} holder={holder} />
      );
      const view = render(stage(part(all)));
      const sigma = await started();
      const layers = {
        nodes: { layers: [palette.nodeLayer] },
        edges: { layers: [palette.edgeLayer] },
      };
      const shown = () => {
        const [node, edge] = [hiddenBy(layers, "nodes"), hiddenBy(layers, "edges")];
        return [
          ...sigma.graph.filterNodes((_, attributes) => !node(attributes)),
          ...sigma.graph.filterEdges((_, attributes) => !edge(attributes)),
        ];
      };
      return {
        sigma,
        store,
        holder,
        shown,
        show: (next: StageScene<Node, Edge>) => view.rerender(stage(next)),
      };
    }

    it("hides what a filter leaves out and shows it again, without dropping or adding an item", async () => {
      const { sigma, shown, show } = await setupFilter();
      const events = vi.fn();
      for (const event of ["nodeAdded", "nodeDropped", "edgeAdded", "edgeDropped"])
        sigma.graph.on(event as "nodeAdded", events);
      expect(shown()).toEqual([...all, "ab", "ac"]);
      show(part(["a", "b"]));
      expect(shown()).toEqual(["a", "b", "ab"]);
      show(part(all));
      expect(shown()).toEqual([...all, "ab", "ac"]);
      expect(events).not.toHaveBeenCalled();
    });

    it("has sigma read only the nodes whose look the filter changed, in place", async () => {
      const { sigma, show } = await setupFilter();
      sigma.refresh.mockClear();
      const next = part(all);
      show({ ...next, nodes: next.nodes.map((n) => (n.id === "b" ? { ...n, label: "B2" } : n)) });
      expect(sigma.refresh.mock.calls[0]?.[0]).toEqual({
        partialGraph: { nodes: ["b"] },
        skipIndexation: true,
        schedule: true,
      });
      expect(sigma.graph.getNodeAttribute("b", "label")).toBe("B2");
    });

    it("takes the labels on screen away at once, and settles the rest once filters rest", async () => {
      const { sigma, show } = await setupFilter();
      sigma.labels.add("c");
      show(part(["a", "b"]));
      expect(sigma.setNodesState.mock.calls).toEqual([[["c"], { parked: true }]]);
      await waitFor(() => expect(sigma.nodeStates.get("d")).toEqual({ parked: true }), {
        timeout: 10 * SETTLE_MS,
      });
      // Then sigma indexes its nodes again, once.
      await waitFor(() =>
        expect(sigma.refresh).toHaveBeenCalledWith({
          partialGraph: { nodes: ["a"] },
          schedule: true,
        }),
      );
      expect(sigma.nodeStates.has("a")).toBe(false);
      show(part(all));
      await waitFor(() => expect(sigma.nodeStates.get("d")).toEqual({ parked: false }), {
        timeout: 10 * SETTLE_MS,
      });
    });

    it("keeps the arrows, Enter and Fit to what is shown", async () => {
      const { sigma, store, holder, show } = await setupFilter();
      show(part(["a", "c"]));
      act(() => store.getState().select(["a"]));
      // b, to the right, is hidden.
      fireEvent.keyDown(screen.getByTestId("stage"), { key: "ArrowRight" });
      expect(store.getState().hoveredId).not.toBe("b");
      act(() => store.getState().hover("b"));
      fireEvent.keyDown(screen.getByTestId("stage"), { key: "Enter" });
      expect(store.getState().selectedIds).toEqual(["a"]);
      holder.stage?.camera.fit();
      // a and c stand at x 20; d, at 5, isn't framed.
      expect(sigma.camera.animate.mock.calls.at(-1)?.[0]).toMatchObject({ x: 20, y: 20 });
    });

    it("drops the rest when the next scene is of another whole", async () => {
      const { sigma, shown, show } = await setupFilter();
      show(part(["a", "b"]));
      show({ ...part(["a", "c"]), whole: {} });
      expect(sigma.graph.nodes()).toEqual(["a", "c"]);
      expect(shown()).toEqual(["a", "c", "ac"]);
    });

    it("gives an item one slot for good, and uploads a mask only when it changed", () => {
      const slots = new Slots();
      expect([slots.of("x"), slots.of("y"), slots.of("x")]).toEqual([0, 1, 0]);
      expect([...slots.show([{ id: "y" }])]).toEqual([255, 0]);
      expect([slots.shows("x"), slots.shows("y"), slots.shows("z")]).toEqual([false, true, false]);
      const mask = createMask("u_mask");
      const texImage2D = vi.fn();
      const gl = new Proxy(
        {},
        { get: (_, name) => (name === "texImage2D" ? texImage2D : () => {}) },
      );
      const texture = mask.lifecycle({ gl: gl as never });
      texture.beforeRender();
      texture.beforeRender();
      expect(texImage2D).toHaveBeenCalledTimes(1);
      mask.set(new Uint8Array(1025));
      texture.beforeRender();
      // Two rows of 1,024 for 1,025 slots.
      expect(texImage2D.mock.calls[1]?.slice(3, 5)).toEqual([1024, 2]);
    });
  });

  // BW-06-25: a hover, a selection or a clock tick tells sigma only about the items it changes.
  describe("flags", () => {
    it("gives sigma each item's flags once it starts, leaving items with none alone", async () => {
      const { rerender } = setup();
      rerender({ flags: flagsFrom(10, 1) });
      const sigma = await started();
      await waitFor(() => expect(sigma.nodeStates.size).toBeGreaterThan(0));
      // a, b and c are right of 10; d isn't. Only ac is heavier than 1.
      expect([...sigma.nodeStates.keys()].sort()).toEqual(["a", "b", "c"]);
      expect(sigma.nodeStates.get("a")).toEqual({ far: true });
      expect([...sigma.edgeStates.keys()]).toEqual(["ac"]);
    });

    it("tells sigma only about the items whose flags changed", async () => {
      const { rerender } = setup();
      rerender({ flags: flagsFrom(10, 1) });
      const sigma = await started();
      await waitFor(() => expect(sigma.nodeStates.size).toBe(3));
      sigma.setNodesState.mockClear();
      sigma.setEdgesState.mockClear();
      // Now b alone is right of 25, and both edges are lighter than 5.
      rerender({ flags: flagsFrom(25, 5) });
      await waitFor(() => expect(sigma.setNodesState).toHaveBeenCalled());
      expect(sigma.setNodesState).toHaveBeenCalledWith(["a", "c"], { far: false });
      expect(sigma.setNodesState).toHaveBeenCalledTimes(1);
      expect(sigma.setEdgesState).toHaveBeenCalledWith(["ac"], { heavy: false });
      sigma.setNodesState.mockClear();
      rerender({ flags: flagsFrom(25, 5) });
      await act(async () => {});
      expect(sigma.setNodesState).not.toHaveBeenCalled();
    });

    it("holds flags while paused, and gives the latest when it shows", async () => {
      const { rerender } = setup();
      const sigma = await started();
      rerender({ flags: flagsFrom(10, 1), paused: true });
      await act(async () => {});
      expect(sigma.setNodesState).not.toHaveBeenCalled();
      rerender({ flags: flagsFrom(10, 1), paused: false });
      await waitFor(() => expect(sigma.nodeStates.size).toBe(3));
    });

    it("reads the flags of what comes, and forgets what left", async () => {
      const flags = flagsFrom(10, 1);
      const { rerender } = setup();
      rerender({ flags });
      const sigma = await started();
      await waitFor(() => expect(sigma.nodeStates.size).toBe(3));
      // b leaves (sigma drops its state with it), then comes back still far: it is told again.
      const without = {
        nodes: scene.nodes.filter((one) => one.id !== "b"),
        edges: [scene.edges[1] as Edge],
      };
      rerender({ scene: without, flags });
      await waitFor(() => expect(sigma.graph.hasNode("b")).toBe(false));
      sigma.nodeStates.delete("b");
      sigma.setNodesState.mockClear();
      rerender({ scene, flags });
      await waitFor(() => expect(sigma.setNodesState).toHaveBeenCalledWith(["b"], { far: true }));
    });

    it("groups the items that take the same flags into one call", () => {
      const known = new Map<string, number>([["x", 1]]);
      const items: [string, number][] = [
        ["x", 1],
        ["y", 3],
        ["z", 3],
        ["w", 0],
      ];
      const calls: [string[], Record<string, boolean>][] = [];
      markItems<number>(
        (callback) => {
          for (const [id, value] of items) callback(id, value);
        },
        { names: ["one", "two"], of: (value) => value },
        known,
        (ids, state) => calls.push([ids, state]),
      );
      expect(calls).toEqual([[["y", "z"], { one: true, two: true }]]);
      expect([...known]).toEqual([
        ["x", 1],
        ["y", 3],
        ["z", 3],
      ]);
      markItems<number>(
        (callback) => callback("y", 0),
        { names: ["one", "two"], of: (value) => value },
        known,
        (ids, state) => calls.push([ids, state]),
      );
      expect(calls.at(-1)).toEqual([["y"], { one: false, two: false }]);
      expect(known.has("y")).toBe(false);
    });

    it("marks a hub's links a slice a frame, and stops when something else is marked", () => {
      const frames: FrameRequestCallback[] = [];
      const request = vi
        .spyOn(window, "requestAnimationFrame")
        .mockImplementation((callback) => frames.push(callback));
      const cancel = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
      const known = new Map<string, number>();
      const ids = Array.from({ length: MARK_SLICE * 2 + 5 }, (_, at) => `l${at}`);
      const sizes: number[] = [];
      const mark = (code: number) =>
        markItems<number>(
          (callback) => {
            for (const id of ids) callback(id, code);
          },
          { names: ["lit"], of: (value) => value },
          known,
          (slice) => sizes.push(slice.length),
        );
      const stop = mark(1);
      expect(sizes).toEqual([MARK_SLICE]);
      frames.shift()?.(0);
      expect(sizes).toEqual([MARK_SLICE, MARK_SLICE]);
      expect(known.size).toBe(MARK_SLICE * 2);
      stop();
      expect(cancel).toHaveBeenCalledWith(1);
      // Only what sigma was told is taken back.
      sizes.length = 0;
      mark(0);
      frames.at(-1)?.(0);
      expect(sizes).toEqual([MARK_SLICE, MARK_SLICE]);
      expect(known.size).toBe(0);
      request.mockRestore();
      cancel.mockRestore();
    });
  });

  describe("pointer", () => {
    it("selects on click (Shift adds, Ctrl toggles) and clears on the empty canvas", async () => {
      const { store } = setup();
      const sigma = await started();
      const click = (id: string, keys: Partial<MouseEvent> = {}) =>
        act(() =>
          sigma.handlers.get("clickNode")?.({
            node: id,
            event: { original: { shiftKey: false, ctrlKey: false, metaKey: false, ...keys } },
          }),
        );
      click("a");
      expect(store.getState().selectedIds).toEqual(["a"]);
      click("b", { shiftKey: true });
      expect(store.getState().selectedIds).toEqual(["a", "b"]);
      click("a", { ctrlKey: true });
      expect(store.getState().selectedIds).toEqual(["b"]);
      act(() => sigma.handlers.get("clickStage")?.({ event: { x: 0, y: 0 } }));
      expect(store.getState().selectedIds).toEqual([]);
    });

    it("takes a dot from a little way off, and a shaky press as a click, but not a drag", async () => {
      const { store } = setup();
      const sigma = await started();
      const settings = sigma.settings as Record<string, number>;
      expect(settings.nodePickingPadding).toBeGreaterThanOrEqual(4);
      expect(settings.draggedEventsTolerance).toBe(Number.POSITIVE_INFINITY);
      const original = { shiftKey: false, ctrlKey: false, metaKey: false };
      const pressAndRelease = (x: number) =>
        act(() => {
          sigma.handlers.get("downNode")?.({ node: "a", event: { x: 100, y: 100 } });
          sigma.handlers.get("clickNode")?.({ node: "a", event: { x, y: 100, original } });
        });
      pressAndRelease(140);
      expect(store.getState().selectedIds).toEqual([]);
      pressAndRelease(103);
      expect(store.getState().selectedIds).toEqual(["a"]);
      // A pan that ends on the empty canvas keeps the selection.
      act(() => {
        sigma.handlers.get("downStage")?.({ event: { x: 10, y: 10 } });
        sigma.handlers.get("clickStage")?.({ event: { x: 90, y: 10 } });
      });
      expect(store.getState().selectedIds).toEqual(["a"]);
    });

    it("hovers on enter, with the tooltip at the pointer, and lets go on leave", async () => {
      const { store, holder } = setup();
      const sigma = await started();
      act(() => sigma.handlers.get("enterNode")?.({ node: "c", event: { x: 12, y: 34 } }));
      expect(store.getState().hoveredId).toBe("c");
      expect(holder.stage?.tip).toEqual({ id: "c", x: 12, y: 34 });
      expect(screen.getByTestId("tip")).toHaveTextContent("c");
      act(() => sigma.handlers.get("leaveNode")?.({}));
      expect(store.getState().hoveredId).toBeNull();
      expect(screen.queryByTestId("tip")).not.toBeInTheDocument();
    });
  });

  describe("keyboard", () => {
    it("moves a cursor between nodes with the arrows, and speaks it", async () => {
      const { store } = setup();
      await started();
      const stage = screen.getByTestId("stage");
      // No cursor yet: the first arrow lands on the node nearest the middle.
      fireEvent.keyDown(stage, { key: "ArrowRight" });
      expect(store.getState().hoveredId).toBe("a");
      expect(screen.getByTestId("spoken")).toHaveTextContent("A, node");
      fireEvent.keyDown(stage, { key: "ArrowRight" });
      expect(store.getState().hoveredId).toBe("b");
      // Nothing further right: the cursor stays.
      fireEvent.keyDown(stage, { key: "ArrowRight" });
      expect(store.getState().hoveredId).toBe("b");
      fireEvent.keyDown(stage, { key: "ArrowLeft" });
      expect(store.getState().hoveredId).toBe("a");
      fireEvent.keyDown(stage, { key: "ArrowDown" });
      expect(store.getState().hoveredId).toBe("c");
    });

    it("selects the cursor on Enter and clears the selection on Escape", async () => {
      const { store } = setup();
      await started();
      const stage = screen.getByTestId("stage");
      fireEvent.keyDown(stage, { key: "ArrowUp" });
      fireEvent.keyDown(stage, { key: "Enter" });
      expect(store.getState().selectedIds).toEqual(["a"]);
      fireEvent.keyDown(stage, { key: "ArrowRight" });
      fireEvent.keyDown(stage, { key: "Enter", shiftKey: true });
      expect(store.getState().selectedIds).toEqual(["a", "b"]);
      fireEvent.keyDown(stage, { key: "Escape" });
      expect(store.getState().selectedIds).toEqual([]);
    });

    it("starts from the selection, runs the camera keys, and leaves other keys alone", async () => {
      const { store, holder } = setup();
      const sigma = await started();
      act(() => store.getState().select(["d"]));
      const stage = screen.getByTestId("stage");
      fireEvent.keyDown(stage, { key: "ArrowRight" });
      expect(store.getState().hoveredId).toBe("a");
      fireEvent.keyDown(stage, { key: "+" });
      expect(sigma.camera.animate).toHaveBeenCalled();
      const other = new KeyboardEvent("keydown", { key: "x", bubbles: true, cancelable: true });
      stage.dispatchEvent(other);
      expect(other.defaultPrevented).toBe(false);
      const pressEscape = () =>
        holder.stage?.onKey({
          key: "Escape",
          nativeEvent: new KeyboardEvent("keydown", { key: "Escape" }),
          preventDefault: () => {},
        } as never);
      act(() => store.getState().clearSelection());
      expect(pressEscape()).toBe(false);
    });

    it("does nothing with the camera before sigma starts", () => {
      const { holder } = setup(null);
      expect(() => holder.stage?.camera.zoomIn()).not.toThrow();
      expect(() => holder.stage?.camera.focus(["a"])).not.toThrow();
    });
  });

  describe("keyboard helpers", () => {
    const points = new Map([
      ["a", { x: 0, y: 0 }],
      ["b", { x: 10, y: 1 }],
      ["c", { x: 10, y: 8 }],
      ["d", { x: 3, y: 9 }],
    ]);

    it("prefers the node straight ahead to one off to the side", () => {
      expect(nearestInDirection({ x: 0, y: 0 }, points, "ArrowRight")).toBe("b");
      expect(nearestInDirection({ x: 0, y: 0 }, points, "ArrowDown")).toBe("d");
      expect(nearestInDirection({ x: 0, y: 0 }, points, "ArrowLeft")).toBeNull();
      expect(nearestInDirection({ x: 0, y: 0 }, points, "Enter")).toBeNull();
    });

    it("starts at the middle with no cursor, and stays put at an edge", () => {
      expect(nextNode(points, null, "ArrowRight", { x: 9, y: 7 })).toBe("c");
      expect(nextNode(points, "b", "ArrowRight", { x: 0, y: 0 })).toBe("b");
      expect(nextNode(points, "gone", "ArrowRight", { x: 0, y: 0 })).toBe("a");
      expect(nextNode(new Map(), null, "ArrowUp", { x: 0, y: 0 })).toBeNull();
    });

    it("reads Shift as add and Ctrl or Cmd as toggle", () => {
      const keys = { shiftKey: false, ctrlKey: false, metaKey: false };
      expect(selectMode(keys)).toBe("replace");
      expect(selectMode({ ...keys, shiftKey: true })).toBe("add");
      expect(selectMode({ ...keys, ctrlKey: true })).toBe("toggle");
      expect(selectMode({ ...keys, metaKey: true })).toBe("toggle");
    });
  });
});
