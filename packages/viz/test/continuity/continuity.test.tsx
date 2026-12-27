// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { buildIndex, type CaseFile, type CaseIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { builtinThemes, type SigmaSkin, sigmaSkin } from "@burn/themes";
import { TooltipProvider } from "@burn/ui";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createLayoutClient, type LayoutClient, type LayoutWorker } from "../../src/layout/layout";
import { computeLayout, type LayoutReply } from "../../src/layout/layout.worker";
import { createSelectionStore, type SelectionStore } from "../../src/store/selection";
import { defaultGraphViewState, GraphView, type GraphViewState } from "../../src/views/GraphView";
import {
  defaultOperationMapState,
  OperationMap,
  type OperationMapState,
} from "../../src/views/OperationMap";
import { clickAt, type Frame, givePanels, leave, onScreen, pointAt } from "../map-canvas";

/**
 * BW-06-18: the graph views keep the analyst's mental map. Positions survive the clock, the map's
 * layers and the graph's filters; a selection never moves the camera; only Re-layout moves what is
 * drawn, and it is named and returns its undo; a deeper ring places only what is new; and nothing
 * on screen reads closeness as a finding. The layout is the real one, run in this thread.
 */

const frames = vi.hoisted(() => [] as Frame[]);
vi.mock("../../src/views/OperationMap/renderer", async (original) => {
  const { recordFrames } = await import("../map-canvas");
  return recordFrames(await original<object>(), frames);
});

// jsdom has no WebGL: a stand-in keeps the graph GraphView draws and records the camera's moves.
type Handler = (payload: unknown) => void;
interface FakeSigma {
  graph: {
    order: number;
    nodes(): string[];
    getNodeAttributes(id: string): { x: number; y: number };
  };
  handlers: Map<string, Handler>;
  camera: { animate: ReturnType<typeof vi.fn>; setState: ReturnType<typeof vi.fn> };
}
const sigmas = vi.hoisted(() => [] as FakeSigma[]);
vi.mock("sigma", () => ({
  default: class {
    graph: unknown;
    styles: unknown;
    handlers = new Map<string, Handler>();
    camera = {
      getState: () => ({ x: 0.5, y: 0.5, ratio: 1, angle: 0 }),
      animate: vi.fn(async () => {}),
      setState: vi.fn(),
      getBoundedRatio: (ratio: number) => ratio,
    };
    constructor(graph: unknown, _container: HTMLElement, options: { styles: unknown }) {
      this.graph = graph;
      this.styles = options.styles;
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
    // A big scene change lets go of the graph and takes it back (BW-06-24).
    bbox: unknown = null;
    getBBox() {
      return { x: [0, 1], y: [0, 1] };
    }
    getCustomBBox() {
      return this.bbox;
    }
    setCustomBBox(bbox: unknown) {
      this.bbox = bbox;
    }
    // As sigma does, the state of items the new graph lacks goes with the old one.
    setGraph(graph: { hasNode(id: string): boolean; hasEdge(id: string): boolean }) {
      for (const id of [...this.nodeStates.keys()])
        if (!graph.hasNode(id)) this.nodeStates.delete(id);
      for (const id of [...this.edgeStates.keys()])
        if (!graph.hasEdge(id)) this.edgeStates.delete(id);
      this.graph = graph;
    }
    on(event: string, handler: Handler) {
      this.handlers.set(event, handler);
    }
    off(event: string) {
      this.handlers.delete(event);
    }
    kill() {}
    getCamera() {
      return this.camera;
    }
    scaleSize(size: number) {
      return size;
    }
    graphToViewport(point: { x: number; y: number }) {
      return point;
    }
    getDimensions() {
      return { width: 400, height: 300 };
    }
  },
}));
vi.mock("sigma/rendering", () => ({
  extremityArrow: () => ({}),
  layerDashed: () => ({ name: "dashed", glsl: "", uniforms: [], attributes: [] }),
  sdfCircle: () => ({ name: "circle" }),
  pathLine: () => ({}),
  pathLoop: () => ({ glsl: "", attributes: [] }),
}));

/** The real layout, answering in this thread a tick later, as the worker would. */
function inThread(): LayoutClient {
  return createLayoutClient((): LayoutWorker => {
    const listeners: ((event: { data: LayoutReply }) => void)[] = [];
    return {
      postMessage(request) {
        const reply = computeLayout(request);
        setTimeout(() => {
          for (const listener of listeners) listener({ data: reply });
        }, 0);
      },
      addEventListener: (_type, listener) => listeners.push(listener),
      terminate() {},
    };
  });
}

/** The app's sample case (BW-06-19): the desk's notes and the transfers between the wallets they name. */
function deskSlice(files: readonly CaseFile[]): CaseFile[] {
  const notes = files.filter((file) => file.path.endsWith(".md"));
  const named = buildIndex(notes);
  const desk = new Set(
    [...(named.nodesByKind.get("wallet") ?? [])].map(
      (id) => (named.graph.getNodeAttributes(id) as { address: string }).address,
    ),
  );
  const table = files.find((file) => file.path === "data/derived/transfers.csv");
  if (!table) throw new Error("the launch desk has no transfers");
  const [header = "", ...rows] = table.content.trimEnd().split("\n");
  const columns = header.split(",");
  const [source, target] = [columns.indexOf("source"), columns.indexOf("target")];
  const kept = rows.filter((row) => {
    const cells = row.split(",");
    return desk.has(cells[source] ?? "") && desk.has(cells[target] ?? "");
  });
  return [...notes, { path: table.path, content: `${[header, ...kept].join("\n")}\n` }];
}

/**
 * The worst-case fixture, loaded at run time: its module imports with `.ts` extensions, which the
 * typecheck doesn't resolve.
 */
type WorstCase = {
  generateWorstCase(seed: number): Promise<{ files: CaseFile[] }>;
};
const worstCase = () => {
  const specifier = "@burn/fixtures/worst-case";
  return import(/* @vite-ignore */ specifier) as Promise<WorstCase>;
};

const skin = sigmaSkin(builtinThemes[0] as (typeof builtinThemes)[number]) as SigmaSkin;
let sample: CaseIndex;

beforeAll(async () => {
  sample = buildIndex(deskSlice(await generateLaunchDesk(1)));
  givePanels();
}, 120_000);

afterEach(() => {
  cleanup();
  sigmas.length = 0;
  frames.length = 0;
});

/** Where each drawn node is, by id. */
const placesOf = (sigma: FakeSigma) =>
  new Map(
    sigma.graph.nodes().map((id) => {
      const { x, y } = sigma.graph.getNodeAttributes(id);
      return [id, [x, y] as const];
    }),
  );
/** The nodes drawn in both pictures that aren't where they were. */
function moved(before: ReturnType<typeof placesOf>, after: ReturnType<typeof placesOf>) {
  return [...after].filter(([id, [x, y]]) => {
    const was = before.get(id);
    return was !== undefined && (was[0] !== x || was[1] !== y);
  });
}

function MapHarness({ store }: { store: SelectionStore }) {
  const [state, setState] = useState<OperationMapState>(defaultOperationMapState);
  return (
    <OperationMap index={sample} skin={skin} store={store} state={state} onStateChange={setState} />
  );
}

function GraphHarness({
  index,
  store,
  layout,
  initial,
}: {
  index: CaseIndex;
  store: SelectionStore;
  layout: LayoutClient;
  initial: GraphViewState;
}) {
  const [state, setState] = useState<GraphViewState>(initial);
  return (
    <GraphView
      index={index}
      skin={skin}
      store={store}
      layout={layout}
      state={state}
      onStateChange={setState}
    />
  );
}

/** The one sigma the view started, once its first layout has drawn something. */
async function drawn() {
  await waitFor(() => expect(sigmas).toHaveLength(1));
  const sigma = sigmas[0] as FakeSigma;
  await waitFor(() => expect(sigma.graph.order).toBeGreaterThan(0));
  await waitFor(() => expect(sigma.handlers.has("clickNode")).toBe(true));
  return sigma;
}

/** The map's last frame, once it has drawn. */
async function mapped() {
  await waitFor(() => expect(frames.length).toBeGreaterThan(0));
  return frames.at(-1) as Frame;
}
const mapPlaces = ({ scene }: Frame) =>
  new Map(scene.nodes.map(({ id, x, y }) => [id, [x, y] as const]));
/** The frame after `act`, whatever it changed. */
async function nextFrame(change: () => void) {
  const count = frames.length;
  act(change);
  await waitFor(() => expect(frames.length).toBeGreaterThan(count));
  return frames.at(-1) as Frame;
}

describe("spatial continuity (BW-06-18)", () => {
  it("the map keeps every wallet in place while the clock runs and the layers change", async () => {
    const store = createSelectionStore();
    render(
      <TooltipProvider>
        <MapHarness store={store} />
      </TooltipProvider>,
    );
    const start = mapPlaces(await mapped());
    const { camera } = (frames.at(-1) as Frame).state;
    expect(start.size).toBeGreaterThan(100);

    // The clock, forward and back: a wallet it hasn't reached waits as a ghost in its place.
    const [first, last] = [Date.parse("2026-06-01T00:00:00Z"), Date.parse("2026-11-01T00:00:00Z")];
    for (const at of [first, (first + last) / 2, last, first, null]) {
      const frame = await nextFrame(() => store.getState().setCursor(at));
      expect(moved(start, mapPlaces(frame))).toEqual([]);
      expect(frame.state.camera).toEqual(camera);
    }

    // Each layer the case has off and on again, from the keyboard.
    const stage = screen.getByRole("application");
    for (const key of ["1", "2", "1", "2"]) {
      const frame = await nextFrame(() => void fireEvent.keyDown(stage, { key }));
      expect(moved(start, mapPlaces(frame))).toEqual([]);
      expect(frame.state.camera).toEqual(camera);
    }
    expect(mapPlaces(await mapped()).size).toBe(start.size);
  });

  it("a selection never moves the camera, in the map or the graph", async () => {
    const store = createSelectionStore();
    render(
      <TooltipProvider>
        <MapHarness store={store} />
        <GraphHarness
          index={sample}
          store={store}
          layout={inThread()}
          initial={{ ...defaultGraphViewState, mode: "global" }}
        />
      </TooltipProvider>,
    );
    const graph = await drawn();
    const frame = await mapped();
    const { camera } = frame.state;
    const stage = screen.getByTestId("operation-stage");
    const wallet = frame.scene.nodes.find((node) => !node.group.crowd)?.id as string;

    clickAt(stage, onScreen(frame, wallet));
    expect(store.getState().selectedIds).toEqual([wallet]);
    act(() => store.getState().hover(wallet));
    await waitFor(() => expect((frames.at(-1) as Frame).state.hovered).toBe(wallet));
    act(() => store.getState().clearSelection());
    await waitFor(() => expect((frames.at(-1) as Frame).state.selected.size).toBe(0));
    for (const { state } of frames) expect(state.camera).toEqual(camera);
    expect(graph.camera.animate).not.toHaveBeenCalled();
    expect(graph.camera.setState).not.toHaveBeenCalled();
  });

  it("the graph keeps every node in place through the shared window and its filters", async () => {
    const store = createSelectionStore();
    render(
      <TooltipProvider>
        <GraphHarness
          index={sample}
          store={store}
          layout={inThread()}
          initial={{ ...defaultGraphViewState, mode: "global" }}
        />
      </TooltipProvider>,
    );
    const sigma = await drawn();
    const start = placesOf(sigma);

    const july = [Date.parse("2026-07-01T00:00:00Z"), Date.parse("2026-08-01T00:00:00Z")] as const;
    act(() => store.getState().setTimeWindow(july));
    await act(async () => {});
    expect(moved(start, placesOf(sigma))).toEqual([]);
    act(() => store.getState().setTimeWindow(null));
    await act(async () => {});
    expect(moved(start, placesOf(sigma))).toEqual([]);
    expect(placesOf(sigma).size).toBe(start.size);
  });

  it("Re-layout is the only action that moves what is drawn; it is named and returns its undo", async () => {
    const layout = inThread();
    const relayout = vi.spyOn(layout, "relayout");
    // Places of the analyst's own: a case that opens with none is already laid out in full.
    const arranged = Object.fromEntries(
      sample.graph
        .nodes()
        .map((id, at) => [id, { x: (at % 20) * 10, y: Math.floor(at / 20) * 10 }]),
    );
    const store = createSelectionStore();
    render(
      <TooltipProvider>
        <GraphHarness
          index={sample}
          store={store}
          layout={layout}
          initial={{ ...defaultGraphViewState, mode: "global", positions: arranged }}
        />
      </TooltipProvider>,
    );
    const sigma = await drawn();
    const start = placesOf(sigma);

    fireEvent.click(screen.getByRole("button", { name: "Re-layout" }));
    await waitFor(() => expect(moved(start, placesOf(sigma)).length).toBeGreaterThan(0));
    const result = await (relayout.mock.results[0]?.value as ReturnType<LayoutClient["relayout"]>);
    expect(result.name).toBe("Re-layout");
    for (const [id, [x, y]] of start) expect(result.undo[id]).toEqual({ x, y });
  });

  it("on the worst case, a ring deeper places only what is new", async () => {
    const { generateWorstCase } = await worstCase();
    const worst = buildIndex((await generateWorstCase(1)).files);
    const store = createSelectionStore();
    const wallet = [...(worst.nodesByKind.get("wallet") ?? [])].find(
      (id) => worst.graph.degree(id) > 2,
    ) as string;
    store.getState().select([wallet]);
    render(
      <TooltipProvider>
        <GraphHarness
          index={worst}
          store={store}
          layout={inThread()}
          initial={{ ...defaultGraphViewState, mode: "local", depth: 1 }}
        />
      </TooltipProvider>,
    );
    const sigma = await drawn();
    const ring = placesOf(sigma);

    fireEvent.click(screen.getByRole("button", { name: "Depth 2" }));
    await waitFor(() => expect(placesOf(sigma).size).toBeGreaterThan(ring.size));
    expect(moved(ring, placesOf(sigma))).toEqual([]);
  }, 120_000);

  it("nothing on screen reads closeness as a finding", async () => {
    const store = createSelectionStore();
    const { container } = render(
      <TooltipProvider>
        <MapHarness store={store} />
      </TooltipProvider>,
    );
    const frame = await mapped();
    const near = /cluster|proximity|nearby|close to|closeness|near each other|same group/i;
    const stage = screen.getByTestId("operation-stage");
    for (const { id } of frame.scene.nodes.slice(0, 25)) {
      pointAt(stage, onScreen(frame, id));
      expect(container.textContent ?? "").not.toMatch(near);
      leave(stage);
    }
    expect(container.textContent ?? "").not.toMatch(near);
  });
});
