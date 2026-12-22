// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { builtinThemes, sigmaSkin } from "@burn/themes";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import Graph from "graphology";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSelectionStore, type SelectionStore } from "../../store/selection";
import { nearestInDirection, nextNode, selectMode } from "./keyboard";
import {
  inOnePass,
  liveStyles,
  ONE_PASS_CHANGES,
  type SigmaStage,
  type SigmaStyles,
  type StageScene,
  sameShape,
  syncGraph,
  useSigmaStage,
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
  setGraphState: ReturnType<typeof vi.fn>;
  graphState: Record<string, unknown>;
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
    graphState: Record<string, unknown>;
    setGraphState = vi.fn((state: Record<string, unknown>) => {
      this.graphState = { ...this.graphState, ...state };
    });
    constructor(
      graph: unknown,
      _container: HTMLElement,
      options: {
        styles: unknown;
        settings: unknown;
        primitives: unknown;
        customGraphState: Record<string, unknown>;
      },
    ) {
      this.graph = graph;
      this.styles = options.styles;
      this.graphState = options.customGraphState;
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
/** A style value as sigma reads it: a function is called, a plain value or a binding is itself. */
const styleValue = (declaration: unknown, group: "nodes" | "edges", key: string) => {
  const value = (declaration as Record<string, Record<string, unknown>>)[group]?.[key];
  return typeof value === "function" ? value({}) : value;
};

interface StageProps {
  scene: StageScene<Node, Edge> | null;
  styles?: SigmaStyles;
  paused?: boolean;
  store: SelectionStore;
  holder: { stage?: SigmaStage<Node, Edge> };
}
function Stage({ scene: drawn, styles: look = styles, paused, store, holder }: StageProps) {
  const stage = useSigmaStage<Node, Edge>({
    scene: drawn,
    styles: look,
    ...(paused !== undefined && { paused }),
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

function setup(drawn: StageScene<Node, Edge> | null = scene) {
  const store = createSelectionStore();
  const holder: { stage?: SigmaStage<Node, Edge> } = {};
  const view = render(<Stage scene={drawn} store={store} holder={holder} />);
  const rerender = (next: Partial<Omit<StageProps, "store" | "holder">>) =>
    view.rerender(
      <Stage
        scene={next.scene === undefined ? drawn : next.scene}
        styles={next.styles ?? styles}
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
      syncGraph(graph, { nodes: [node("a", 0, 0)], edges: [] });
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
      syncGraph(graph, local, onePass);
      expect(onePass).toHaveBeenCalledTimes(1);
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

    it("restyles a new look of the same shape in place, through sigma's graph state", async () => {
      const { rerender } = setup();
      const sigma = await started();
      sigma.setStyles.mockClear();
      sigma.setGraphState.mockClear();
      rerender({ styles });
      expect(sigma.setGraphState).not.toHaveBeenCalled();
      rerender({ styles: darker });
      expect(sigma.setGraphState).toHaveBeenCalledTimes(1);
      expect(sigma.setStyles).not.toHaveBeenCalled();
      // The declaration sigma holds reads the new look.
      expect(styleValue(sigma.styles, "nodes", "color")).toBe("#000");
      expect(styleValue(sigma.styles, "edges", "color")).toBe("#444");
      expect(sigmas).toHaveLength(1);
    });

    it("installs a new declaration only for a look of another shape", async () => {
      const { rerender } = setup();
      const sigma = await started();
      sigma.setStyles.mockClear();
      const sized = { nodes: { color: "#000", size: 3 }, edges: { color: "#444" } };
      rerender({ styles: sized as unknown as SigmaStyles });
      expect(sigma.setStyles).toHaveBeenCalledTimes(1);
      expect(styleValue(sigma.styles, "nodes", "size")).toBe(3);
    });

    it("holds new looks while paused, and applies the latest when it shows", async () => {
      const { rerender } = setup();
      const sigma = await started();
      sigma.setGraphState.mockClear();
      rerender({ styles: darker, paused: true });
      rerender({ styles: { ...darker } as SigmaStyles, paused: true });
      expect(sigma.setGraphState).not.toHaveBeenCalled();
      rerender({ styles: { ...darker } as SigmaStyles, paused: false });
      expect(sigma.setGraphState).toHaveBeenCalledTimes(1);
    });

    it("compares shapes by keys and bindings, not by values", () => {
      const x = { attribute: "x" };
      const one = { nodes: { x, color: "#fff", size: () => 1 } } as unknown as SigmaStyles;
      const same = { nodes: { x: { attribute: "x" }, color: "#000", size: () => 2 } };
      const moved = { nodes: { x: { attribute: "left" }, color: "#000", size: () => 2 } };
      const more = { nodes: { x, color: "#000", size: () => 2, zIndex: 1 } };
      expect(sameShape(one, same as unknown as SigmaStyles)).toBe(true);
      expect(sameShape(one, moved as unknown as SigmaStyles)).toBe(false);
      expect(sameShape(one, more as unknown as SigmaStyles)).toBe(false);
      expect(sameShape(one, { ...one, edges: {} } as SigmaStyles)).toBe(false);
    });

    it("keeps bindings and makes every value read the current look", () => {
      const x = { attribute: "x" };
      const current = { current: { nodes: { x, color: "#fff" } } as unknown as SigmaStyles };
      const live = liveStyles(current, current.current) as unknown as {
        nodes: { x: unknown; color: () => string };
      };
      expect(live.nodes.x).toBe(x);
      expect(live.nodes.color()).toBe("#fff");
      current.current = { nodes: { x, color: (_: unknown) => "#123" } } as unknown as SigmaStyles;
      expect(live.nodes.color()).toBe("#123");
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
      act(() => sigma.handlers.get("clickStage")?.({}));
      expect(store.getState().selectedIds).toEqual([]);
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
