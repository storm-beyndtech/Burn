// @vitest-environment jsdom
import { buildIndex, type CaseIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { builtinThemes, type SigmaSkin, sigmaSkin } from "@burn/themes";
import { TooltipProvider } from "@burn/ui";
import { act, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { LayoutClient } from "../src/layout/layout";
import { computeLayout } from "../src/layout/layout.worker";
import { inkOf, nodeLook, rgba } from "../src/parts/SigmaStage/looks";
import { createSelectionStore, type SelectionStore } from "../src/store/selection";
import { defaultGraphViewState, GraphView } from "../src/views/GraphView";
import { defaultOperationMapState, OperationMap } from "../src/views/OperationMap";
import { type ContractView, selectionContract } from "./contract";
import { clickAt, type Frame, givePanels, leave, onScreen, pointAt } from "./map-canvas";

/**
 * BW-06-13: GraphView and OperationMap read the same index and selection store, and both join the
 * cross-view contract (BW-06-06) here. Popouts render from the main window's tree, so they read
 * the same store (BW-06-05) and need no case of their own.
 */

const frames = vi.hoisted(() => [] as Frame[]);
vi.mock("../src/views/OperationMap/renderer", async (original) => {
  const { recordFrames } = await import("./map-canvas");
  return recordFrames(await original<object>(), frames);
});
/** Frames run when the test asks: what the map shows is read from the frame a change asked for. */
let waiting: FrameRequestCallback[] = [];
function runFrames() {
  const due = waiting;
  waiting = [];
  act(() => {
    for (const each of due) each(performance.now());
  });
}

// jsdom has no WebGL: a stand-in keeps what each view hands sigma, so the test reads what it draws.
type Handler = (payload: unknown) => void;
interface FakeSigma {
  graph: { nodes(): string[]; getNodeAttributes(id: string): Record<string, unknown> };
  styles: unknown;
  primitives: unknown;
  nodeStates: Map<string, Record<string, boolean>>;
  handlers: Map<string, Handler>;
}
const sigmas = vi.hoisted(() => [] as FakeSigma[]);
vi.mock("sigma", () => ({
  default: class {
    graph: unknown;
    styles: unknown;
    primitives: unknown;
    handlers = new Map<string, Handler>();
    constructor(
      graph: unknown,
      _container: HTMLElement,
      options: { styles: unknown; primitives: unknown },
    ) {
      this.graph = graph;
      this.styles = options.styles;
      this.primitives = options.primitives;
      sigmas.push(this as unknown as FakeSigma);
    }
    getMouseCaptor() {
      return { draggedEvents: 0 };
    }
    scheduleRender() {}
    setSetting() {}
    getNodeDisplayedLabels() {
      return new Set<string>();
    }
    refresh() {}
    setStyles(styles: unknown) {
      this.styles = styles;
    }
    // Item flags, as sigma keeps them (BW-06-25).
    nodeStates = new Map<string, Record<string, boolean>>();
    edgeStates = new Map<string, Record<string, boolean>>();
    setNodesState(ids: string[], state: Record<string, boolean>) {
      for (const id of ids) this.nodeStates.set(id, { ...this.nodeStates.get(id), ...state });
    }
    setEdgesState(ids: string[], state: Record<string, boolean>) {
      for (const id of ids) this.edgeStates.set(id, { ...this.edgeStates.get(id), ...state });
    }
    on(event: string, handler: Handler) {
      this.handlers.set(event, handler);
    }
    off(event: string) {
      this.handlers.delete(event);
    }
    getCamera() {
      return { getState: () => ({ x: 0.5, y: 0.5, ratio: 1, angle: 0 }) };
    }
    getDimensions() {
      return { width: 400, height: 300 };
    }
    scaleSize(size: number) {
      return size;
    }
    graphToViewport(point: { x: number; y: number }) {
      return point;
    }
    kill() {}
  },
}));
vi.mock("sigma/rendering", () => ({
  extremityArrow: () => ({}),
  layerDashed: () => ({ name: "dashed", glsl: "", uniforms: [], attributes: [] }),
  sdfCircle: () => ({ name: "circle" }),
  pathLine: () => ({}),
  pathLoop: () => ({ glsl: "", attributes: [] }),
}));

const skin = sigmaSkin(builtinThemes[0] as (typeof builtinThemes)[number]) as SigmaSkin;

/** A small case: the launch desk's first wallets, enough for two views to share. */
let index: CaseIndex;
let ids: [string, string];
let positions: Record<string, { x: number; y: number }>;

beforeAll(async () => {
  givePanels();
  vi.stubGlobal("requestAnimationFrame", (each: FrameRequestCallback) => waiting.push(each));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  const files = (await generateLaunchDesk(1))
    .filter((file) => file.path.startsWith("entities/wallets/"))
    .slice(0, 3);
  index = buildIndex(files);
  const wallets: string[] = [];
  index.graph.forEachNode((id, node) => {
    if (node.kind === "wallet") wallets.push(id);
  });
  if (wallets.length < 2) throw new Error("the sample needs two wallets");
  ids = [wallets[0] as string, wallets[1] as string];
  // Every node placed up front, so the view draws on its first render.
  const reply = computeLayout({
    id: 1,
    type: "place",
    nodes: index.graph.nodes(),
    edges: [],
    kept: {},
  });
  if (reply.type !== "laid-out") throw new Error("layout failed");
  positions = reply.positions;
});

const idle: LayoutClient = {
  place: async (_input, kept) => kept,
  relayout: async (_input, current) => ({ name: "Re-layout", positions: current, undo: current }),
  dispose: () => {},
};

/** Reads a sigma-drawn view through the stand-in: what it selects, hovers and paints. */
function drawnView(name: string, view: (store: SelectionStore) => ReactElement): ContractView {
  return {
    name,
    mount(store, container) {
      const before = sigmas.length;
      render(<TooltipProvider>{view(store)}</TooltipProvider>, { container });
      const sigma = sigmas[before];
      if (!sigma) throw new Error(`${name} didn't start sigma`);
      const handler = (event: string) => {
        const found = sigma.handlers.get(event);
        if (!found) throw new Error(`${name} doesn't listen for ${event}`);
        return found;
      };
      // What the canvas shows: the nodes drawn in the selection's colour.
      const drawnIn = (colour: string) => {
        return sigma.graph
          .nodes()
          .filter(
            (id) =>
              inkOf(
                sigma.primitives,
                nodeLook(sigma.styles, sigma.graph.getNodeAttributes(id), sigma.nodeStates.get(id))
                  .color,
              ) === rgba(colour),
          );
      };
      return {
        select: (id) =>
          handler("clickNode")({ node: id, event: { original: new MouseEvent("click") } }),
        hover: (id) =>
          id ? handler("enterNode")({ node: id, event: { x: 0, y: 0 } }) : handler("leaveNode")({}),
        selected: () => drawnIn(skin.label.color),
        hovered: () => sigma.graph.nodes().find((id) => sigma.nodeStates.get(id)?.hot) ?? null,
      };
    },
  };
}

const graphView = drawnView("GraphView", (store) => (
  <GraphView
    index={index}
    skin={skin}
    store={store}
    layout={idle}
    state={{ ...defaultGraphViewState, positions }}
  />
));

/** Reads the case map through its last frame: its own canvas (ADR-044), not sigma's. */
const operationMap: ContractView = {
  name: "OperationMap",
  mount(store, container) {
    const { getByTestId } = render(
      <TooltipProvider>
        <OperationMap index={index} skin={skin} store={store} state={defaultOperationMapState} />
      </TooltipProvider>,
      { container },
    );
    const stage = getByTestId("operation-stage");
    const frame = () => {
      runFrames();
      const last = frames.at(-1);
      if (!last) throw new Error("OperationMap drew nothing");
      return last;
    };
    return {
      select: (id) => clickAt(stage, onScreen(frame(), id)),
      hover: (id) => (id ? pointAt(stage, onScreen(frame(), id)) : leave(stage)),
      selected: () => [...frame().state.selected],
      hovered: () => frame().state.hovered,
    };
  },
};

describe("one index, two views", () => {
  // The contract's ids are read when its tests run, after the sample is built.
  const lazy = new Proxy([] as unknown as [string, string], {
    get: (_target, key) => ids[key as unknown as 0 | 1],
  });
  selectionContract(graphView, operationMap, lazy);

  it("both views draw the same wallets from the one index", () => {
    const store = createSelectionStore();
    const mount = (view: ContractView) =>
      view.mount(store, document.body.appendChild(document.createElement("div")));
    const graph = mount(graphView);
    const map = mount(operationMap);
    act(() => store.getState().select([...ids]));
    expect([...graph.selected()].sort()).toEqual([...ids].sort());
    expect([...map.selected()].sort()).toEqual([...ids].sort());
  });
});
