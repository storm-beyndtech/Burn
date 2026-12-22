// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { buildIndex, type CaseIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { builtinThemes, type SigmaSkin, sigmaSkin } from "@burn/themes";
import { TooltipProvider } from "@burn/ui";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { LayoutClient, Positions } from "../src/layout/layout";
import { computeLayout } from "../src/layout/layout.worker";
import { edgeLook } from "../src/parts/SigmaStage/looks";
import { createSelectionStore } from "../src/store/selection";
import { defaultGraphViewState, GraphView } from "../src/views/GraphView";
import { defaultOperationMapState, OperationMap } from "../src/views/OperationMap";
import { TimelineView } from "../src/views/TimelineView";

/**
 * BW-06-17: a brush on the timeline sets the shared time window, and the map and the graph filter
 * to it live; clearing the window gives them everything back. The Sankey joins in M21.
 */

// jsdom has no WebGL: a stand-in keeps what each view hands sigma, so the test reads what it draws.
interface FakeSigma {
  graph: {
    order: number;
    edges(): string[];
    getEdgeAttributes(id: string): Record<string, unknown>;
  };
  styles: unknown;
  edgeStates: Map<string, Record<string, boolean>>;
}
const sigmas = vi.hoisted(() => [] as FakeSigma[]);
vi.mock("sigma", () => ({
  default: class {
    graph: unknown;
    styles: unknown;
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
    on() {}
    off() {}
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

/** Every 200th transfer of the launch desk: five months of flows between a few hundred wallets. */
let index: CaseIndex;
let positions: Positions;

beforeAll(async () => {
  const files = await generateLaunchDesk(1);
  const transfers = files.find((file) => file.path === "data/derived/transfers.csv");
  if (!transfers) throw new Error("the launch desk has no transfers");
  const [header, ...rows] = transfers.content.trim().split("\n");
  const picked = rows.filter((_, at) => at % 200 === 0);
  index = buildIndex([
    { ...transfers, content: `${[header, ...picked].join("\n")}\n` },
    ...files.filter((file) => file.path === "00_CASE.md"),
  ]);
  // Every node placed up front, so both canvases draw on their first render.
  const reply = computeLayout({
    id: 1,
    type: "place",
    nodes: index.graph.nodes(),
    edges: [],
    kept: {},
  });
  if (reply.type !== "laid-out") throw new Error("layout failed");
  positions = reply.positions;
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
}, 60_000);

const idle: LayoutClient = {
  place: async (_input, kept) => kept,
  relayout: async (_input, current) => ({ name: "Re-layout", positions: current, undo: current }),
  dispose: () => {},
};

/** The map's links its look shows, as sigma reads its styles with each link's flags. */
const shownLinks = (sigma: FakeSigma) =>
  sigma.graph
    .edges()
    .filter(
      (id) =>
        edgeLook(sigma.styles, sigma.graph.getEdgeAttributes(id), sigma.edgeStates.get(id))
          .visibility === "visible",
    ).length;

describe("brushing the timeline", () => {
  it("filters the map and the graph live, and clearing gives everything back", async () => {
    const store = createSelectionStore();
    render(
      <TooltipProvider>
        <OperationMap
          index={index}
          skin={skin}
          store={store}
          layout={idle}
          state={{ ...defaultOperationMapState, positions }}
        />
        <GraphView
          index={index}
          skin={skin}
          store={store}
          layout={idle}
          state={{ ...defaultGraphViewState, positions }}
        />
        <TimelineView index={index} store={store} />
      </TooltipProvider>,
    );
    await waitFor(() => expect(sigmas).toHaveLength(2));
    const [map, graph] = sigmas as [FakeSigma, FakeSigma];
    await waitFor(() => expect(graph.graph.order).toBeGreaterThan(0));
    const links = shownLinks(map);
    // The graph keeps its wallets and drops the links with no flow in the window.
    const flows = graph.graph.edges().length;
    expect(links).toBeGreaterThan(0);

    // jsdom measures nothing: the plot starts 104px in and is 496px wide. Brush its first fifth.
    const clock = screen.getByTestId("timeline-clock");
    fireEvent.pointerDown(clock, { clientX: 104, button: 0, pointerId: 1 });
    fireEvent.pointerMove(clock, { clientX: 204, pointerId: 1 });
    fireEvent.pointerUp(clock, { clientX: 204, pointerId: 1 });
    expect(store.getState().timeWindow).not.toBeNull();

    await waitFor(() => expect(shownLinks(map)).toBeLessThan(links));
    expect(shownLinks(map)).toBeGreaterThan(0);
    await waitFor(() => expect(graph.graph.edges().length).toBeLessThan(flows));
    expect(graph.graph.edges().length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: /remove/i }));
    expect(store.getState().timeWindow).toBeNull();
    await waitFor(() => expect(shownLinks(map)).toBe(links));
    await waitFor(() => expect(graph.graph.edges().length).toBe(flows));
  });

  it("moves no wallet when the window changes", async () => {
    const store = createSelectionStore();
    sigmas.length = 0;
    render(
      <TooltipProvider>
        <OperationMap
          index={index}
          skin={skin}
          store={store}
          layout={idle}
          state={{ ...defaultOperationMapState, positions }}
        />
      </TooltipProvider>,
    );
    await waitFor(() => expect(sigmas).toHaveLength(1));
    const [map] = sigmas as [FakeSigma];
    const drawn = map.graph as unknown as {
      nodes(): string[];
      getNodeAttributes(id: string): { x: number; y: number };
    };
    const where = () =>
      drawn.nodes().map((id) => {
        const { x, y } = drawn.getNodeAttributes(id);
        return [id, x, y];
      });
    const before = JSON.stringify(where());
    const [from, to] = [Date.parse("2026-06-01T00:00:00Z"), Date.parse("2026-07-01T00:00:00Z")];
    act(() => store.getState().setTimeWindow([from, to]));
    act(() => store.getState().setTimeWindow(null));
    expect(JSON.stringify(where())).toBe(before);
  });
});
