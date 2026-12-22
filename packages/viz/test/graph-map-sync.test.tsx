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
import { nodeLook } from "../src/parts/SigmaStage/looks";
import { createSelectionStore, type SelectionStore } from "../src/store/selection";
import { defaultGraphViewState, GraphView } from "../src/views/GraphView";
import { defaultOperationMapState, OperationMap } from "../src/views/OperationMap";
import { type ContractView, selectionContract } from "./contract";

/**
 * BW-06-13: GraphView and OperationMap read the same index and selection store, and both join the
 * cross-view contract (BW-06-06) here. Popouts render from the main window's tree, so they read
 * the same store (BW-06-05) and need no case of their own.
 */

// jsdom has no WebGL: a stand-in keeps what each view hands sigma, so the test reads what it draws.
type Handler = (payload: unknown) => void;
interface FakeSigma {
  graph: { nodes(): string[]; getNodeAttributes(id: string): Record<string, unknown> };
  styles: unknown;
  nodeStates: Map<string, Record<string, boolean>>;
  handlers: Map<string, Handler>;
}
const sigmas = vi.hoisted(() => [] as FakeSigma[]);
vi.mock("sigma", () => ({
  default: class {
    graph: unknown;
    styles: unknown;
    handlers = new Map<string, Handler>();
    constructor(graph: unknown, _container: HTMLElement, options: { styles: unknown }) {
      this.graph = graph;
      this.styles = options.styles;
      sigmas.push(this as unknown as FakeSigma);
    }
    scheduleRender() {}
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
    kill() {}
  },
}));
vi.mock("sigma/rendering", () => ({
  extremityArrow: () => ({}),
  layerDashed: () => ({ name: "dashed", glsl: "", uniforms: [], attributes: [] }),
  pathLine: () => ({}),
  pathLoop: () => ({}),
}));

const skin = sigmaSkin(builtinThemes[0] as (typeof builtinThemes)[number]) as SigmaSkin;

/** A small case: the launch desk's first wallets, enough for two views to share. */
let index: CaseIndex;
let ids: [string, string];
let positions: Record<string, { x: number; y: number }>;

beforeAll(async () => {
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
      // What the canvas shows: the nodes drawn in the selection's or the hover's colour.
      const drawnIn = (colour: string) => {
        return sigma.graph
          .nodes()
          .filter(
            (id) =>
              nodeLook(sigma.styles, sigma.graph.getNodeAttributes(id), sigma.nodeStates.get(id))
                .color === colour,
          );
      };
      return {
        select: (id) =>
          handler("clickNode")({ node: id, event: { original: new MouseEvent("click") } }),
        hover: (id) =>
          id ? handler("enterNode")({ node: id, event: { x: 0, y: 0 } }) : handler("leaveNode")({}),
        selected: () => drawnIn(skin.node.selected),
        hovered: () => drawnIn(skin.node.hovered)[0] ?? null,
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

const operationMap = drawnView("OperationMap", (store) => (
  <OperationMap
    index={index}
    skin={skin}
    store={store}
    layout={idle}
    state={{ ...defaultOperationMapState, positions }}
  />
));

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
