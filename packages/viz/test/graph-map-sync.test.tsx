// @vitest-environment jsdom
import { buildIndex, type CaseIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { builtinThemes, type SigmaSkin, sigmaSkin } from "@burn/themes";
import { TooltipProvider } from "@burn/ui";
import { act, render } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { LayoutClient } from "../src/layout/layout";
import { computeLayout } from "../src/layout/layout.worker";
import { createSelectionStore } from "../src/store/selection";
import { defaultGraphViewState, GraphView } from "../src/views/GraphView";
import { type ContractView, readMarked, selectionContract } from "./contract";

/**
 * BW-06-13: GraphView and OperationMap read the same index and selection store. GraphView joins
 * the cross-view contract (BW-06-06) here, against a plain list of the same nodes, and
 * OperationMap joins this file when it lands (BW-06-C16). Popouts render from the main window's
 * tree, so they read the same store (BW-06-05) and need no case of their own.
 */

// jsdom has no WebGL: a stand-in keeps what GraphView hands sigma, so the test reads what it draws.
type Handler = (payload: unknown) => void;
type StyleFn = (attributes: Record<string, unknown>) => unknown;
interface FakeSigma {
  graph: { nodes(): string[]; getNodeAttributes(id: string): Record<string, unknown> };
  styles: { nodes: Record<string, unknown> };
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
    setStyles(styles: unknown) {
      this.styles = styles;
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
  layerDashed: () => ({}),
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

const graphView: ContractView = {
  name: "GraphView",
  mount(store, container) {
    const before = sigmas.length;
    render(
      <TooltipProvider>
        <GraphView
          index={index}
          skin={skin}
          store={store}
          layout={idle}
          state={{ ...defaultGraphViewState, positions }}
        />
      </TooltipProvider>,
      { container },
    );
    const sigma = sigmas[before];
    if (!sigma) throw new Error("GraphView didn't start sigma");
    const handler = (event: string) => {
      const found = sigma.handlers.get(event);
      if (!found) throw new Error(`GraphView doesn't listen for ${event}`);
      return found;
    };
    // What the canvas shows: the nodes drawn in the selection's or the hover's colour.
    const drawnIn = (colour: string) => {
      const paint = sigma.styles.nodes.color as StyleFn;
      return sigma.graph
        .nodes()
        .filter((id) => paint(sigma.graph.getNodeAttributes(id)) === colour);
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

/** A plain list of the same nodes: the other side of the contract until OperationMap lands. */
const list: ContractView = {
  name: "a node list",
  mount(store, container) {
    const draw = () => {
      const { selectedIds, hoveredId } = store.getState();
      container.replaceChildren(
        ...ids.map((id) => {
          const button = document.createElement("button");
          button.dataset.nodeId = id;
          button.setAttribute("aria-pressed", String(selectedIds.includes(id)));
          button.dataset.hovered = String(hoveredId === id);
          return button;
        }),
      );
    };
    draw();
    store.subscribe(draw);
    return {
      select: (id) => store.getState().select([id]),
      hover: (id) => store.getState().hover(id),
      selected: () => readMarked(container, "aria-pressed"),
      hovered: () => readMarked(container, "data-hovered")[0] ?? null,
    };
  },
};

describe("one index, two views", () => {
  // The contract's ids are read when its tests run, after the sample is built.
  const lazy = new Proxy([] as unknown as [string, string], {
    get: (_target, key) => ids[key as unknown as 0 | 1],
  });
  selectionContract(graphView, list, lazy);

  it("both views draw the same wallets from the one index", () => {
    const store = createSelectionStore();
    const handle = graphView.mount(store, document.body.appendChild(document.createElement("div")));
    act(() => store.getState().select([...ids]));
    expect([...handle.selected()].sort()).toEqual([...ids].sort());
  });
});
