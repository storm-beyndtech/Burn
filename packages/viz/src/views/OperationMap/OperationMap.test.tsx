// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { buildIndex, type CaseIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { builtinThemes, type SigmaSkin, sigmaSkin } from "@burn/themes";
import { TooltipProvider } from "@burn/ui";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { LayoutClient, LayoutInput, Positions } from "../../layout/layout";
import { dependencyOf, edgeLook, nodeLook } from "../../parts/SigmaStage/looks";
import { createSelectionStore } from "../../store/selection";
import {
  defaultOperationMapState,
  OperationMap,
  type OperationMapState,
  revealStep,
} from "./OperationMap";

// jsdom has no WebGL: a stand-in records what OperationMap hands sigma.
type Handler = (payload: unknown) => void;
const sigmas = vi.hoisted(() => [] as FakeSigma[]);
interface FakeSigma {
  graph: {
    order: number;
    nodes(): string[];
    edges(): string[];
    hasNode(id: string): boolean;
    getNodeAttributes(id: string): Record<string, unknown>;
    getEdgeAttributes(id: string): Record<string, unknown>;
  };
  styles: unknown;
  nodeStates: Map<string, Record<string, boolean>>;
  edgeStates: Map<string, Record<string, boolean>>;
  primitives: {
    edges: {
      extremities: unknown[];
      layers: { name: string; glsl: string; uniforms: { name: string; value: number }[] }[];
    };
  };
  scheduleRender: ReturnType<typeof vi.fn>;
  handlers: Map<string, Handler>;
  camera: { animate: ReturnType<typeof vi.fn> };
  killed: boolean;
  settings: Record<string, unknown>;
}
vi.mock("sigma", () => ({
  default: class {
    graph: unknown;
    styles: unknown;
    primitives: unknown;
    handlers = new Map<string, Handler>();
    killed = false;
    camera = {
      getState: () => ({ x: 0.5, y: 0.5, ratio: 1, angle: 0 }),
      animate: vi.fn(async () => {}),
      getBoundedRatio: (ratio: number) => ratio,
    };
    settings: unknown;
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
    setStyles(styles: unknown) {
      this.styles = styles;
    }
    scheduleRender = vi.fn();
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
vi.mock("sigma/rendering", () => ({
  extremityArrow: () => ({ name: "arrow" }),
  layerDashed: () => ({ name: "dashed", glsl: "", uniforms: [], attributes: [] }),
  pathLine: () => ({ name: "line" }),
  pathLoop: () => ({ name: "loop" }),
}));

const HUB = "3QzMrcyf5TTH4U9wSvgaq9F379qyFA6eY5utGdju3QKe";
const HUB_ID = `wallet:solana:${HUB}`;
/** Three hours into the sample: some flows have happened, some haven't. */
const MIDWAY = Date.parse("2026-06-01T03:00:00Z");

let index: CaseIndex;
let bare: CaseIndex;
const skins = builtinThemes.map(sigmaSkin);
const skin = skins[0] as SigmaSkin;

beforeAll(async () => {
  // The launch desk's hub and its first 60 transfers, with the notes that name the wallets.
  const files = await generateLaunchDesk(1);
  const transfers = files.find((file) => file.path === "data/derived/transfers.csv");
  if (!transfers) throw new Error("the launch desk has no transfers");
  const [header, ...rows] = transfers.content.trim().split("\n");
  const picked = rows.filter((row) => row.includes(HUB)).slice(0, 60);
  const addresses = new Set(
    picked.flatMap((row) => {
      const cells = row.split(",");
      return [cells[3], cells[4], cells[7]];
    }),
  );
  const notes = files.filter((file) => {
    if (!file.path.startsWith("entities/")) return false;
    const address = /^address: "?([1-9A-HJ-NP-Za-km-z]+)"?$/m.exec(file.content)?.[1];
    return address !== undefined && addresses.has(address);
  });
  index = buildIndex([{ ...transfers, content: `${[header, ...picked].join("\n")}\n` }, ...notes]);
  bare = buildIndex(files.filter((file) => file.path === "00_CASE.md"));
  // The comets' canvas: jsdom draws nothing.
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
});

afterEach(() => {
  cleanup();
  sigmas.length = 0;
});

/** Places every wallet it's asked about on a row; records each request. */
function fakeLayout() {
  const calls: { input: LayoutInput; kept: Positions }[] = [];
  const layout: LayoutClient = {
    async place(input, kept) {
      calls.push({ input, kept });
      const placed: Record<string, { x: number; y: number }> = {};
      input.nodes.forEach((id, at) => {
        placed[id] = kept[id] ?? { x: at, y: at % 3 };
      });
      return placed;
    },
    async relayout(input, current) {
      const positions: Record<string, { x: number; y: number }> = {};
      input.nodes.forEach((id, at) => {
        positions[id] = { x: -at, y: 0 };
      });
      return { name: "Re-layout", positions, undo: current };
    },
    dispose: vi.fn(),
  };
  return { layout, calls };
}

type Props = Parameters<typeof OperationMap>[0];
/** `harness` keeps the state as an owner would; `fixed` never changes it; `own` gives none. */
type Holder = "harness" | "fixed" | "own";

type HarnessProps = {
  base: Omit<Props, "state" | "onStateChange">;
  given: OperationMapState | undefined;
  onStateChange: Props["onStateChange"];
  holder: Holder;
};

function Harness({ base, given, onStateChange, holder }: HarnessProps) {
  const [state, setState] = useState<OperationMapState>(given ?? defaultOperationMapState);
  let view: ReactNode;
  if (holder === "own") view = <OperationMap {...base} />;
  else if (holder === "fixed")
    view = (
      <OperationMap
        {...base}
        state={given ?? defaultOperationMapState}
        {...(onStateChange && { onStateChange })}
      />
    );
  else
    view = (
      <OperationMap
        {...base}
        state={state}
        onStateChange={(next) => {
          setState(next);
          onStateChange?.(next);
        }}
      />
    );
  return <TooltipProvider>{view}</TooltipProvider>;
}

function setup(
  props: Partial<Props> = {},
  selected: string[] = [],
  holder: Holder = "harness",
  cursor: number | null = null,
) {
  const store = createSelectionStore();
  store.getState().select(selected);
  store.getState().setCursor(cursor);
  const { layout, calls } = fakeLayout();
  const element = (extra: Partial<Props>) => {
    const { state: given, onStateChange, ...rest } = { ...props, ...extra };
    return (
      <Harness
        base={{ index, skin, store, layout, ...rest }}
        given={given}
        onStateChange={onStateChange}
        holder={holder}
      />
    );
  };
  const rendered = render(element({}));
  const rerender = (next: Partial<Props>) => rendered.rerender(element(next));
  return { store, calls, layout, rerender };
}

/** The last state a spy was given. */
function lastState(spy: ReturnType<typeof vi.fn>): OperationMapState {
  const state = spy.mock.lastCall?.[0];
  if (!state) throw new Error("no state reported");
  return state as OperationMapState;
}

const drawn = async () => {
  await waitFor(() => expect(sigmas).toHaveLength(1));
  const sigma = sigmas[0] as FakeSigma;
  // The view listens once sigma has started, a render later.
  await waitFor(() => expect(sigma.handlers.has("enterNode")).toBe(true));
  return sigma;
};
/** An item's display value for `key`, as sigma would draw it with the flags the view gave it. */
const nodeStyle = (sigma: FakeSigma, key: string) => (attributes: Record<string, unknown>) =>
  nodeLook(sigma.styles, attributes, sigma.nodeStates.get(attributes.id as string))[key];
const edgeStyle = (sigma: FakeSigma, key: string) => (attributes: Record<string, unknown>) =>
  edgeLook(sigma.styles, attributes, sigma.edgeStates.get(attributes.id as string))[key];
const node = (sigma: FakeSigma, id: string) => sigma.graph.getNodeAttributes(id);
const edges = (sigma: FakeSigma) =>
  sigma.graph.edges().map((id) => sigma.graph.getEdgeAttributes(id));
/** The links' layer that reads the clock (BW-06-25). */
const clockLayer = (sigma: FakeSigma) => {
  const layer = sigma.primitives.edges.layers.find((each) => each.name === "clocked");
  if (!layer) throw new Error("the map draws no clocked links");
  return layer;
};
/** Whether the links' shader quiets a link: its reveal step is past the clock's, as the glsl reads. */
const notReached = (sigma: FakeSigma, attributes: Record<string, unknown>) =>
  (edgeLook(sigma.styles, attributes).reveal as number) >
  (clockLayer(sigma).uniforms.find((uniform) => uniform.name === "u_cursor")?.value as number);

describe("OperationMap", () => {
  describe("index", () => {
    it("shows the loading state while the case loads", () => {
      setup({ index: null });
      const view = screen.getByTestId("operation-map");
      expect(view).toHaveAttribute("data-state", "loading");
      expect(view).toHaveAttribute("aria-busy", "true");
      expect(screen.getByText("Loading the case…")).toBeInTheDocument();
    });

    it("draws the wallets, the funds between them and the fee payers' roles", async () => {
      setup();
      const sigma = await drawn();
      expect(sigma.graph.hasNode(HUB_ID)).toBe(true);
      const layers = new Set(edges(sigma).map((edge) => edge.layer));
      expect(layers).toEqual(new Set(["funds", "payer"]));
      expect(screen.getByRole("application")).toHaveAccessibleName(
        expect.stringMatching(/^Operation map: \d+ wallets, \d+ links\./),
      );
      // A funds link sums every flow between two wallets in one asset.
      const funds = edges(sigma).filter((edge) => edge.layer === "funds");
      expect(new Set(funds.map((edge) => edge.id)).size).toBe(funds.length);
    });

    it("funds point the way the value went; roles carry no arrow", async () => {
      setup();
      const sigma = await drawn();
      expect(sigma.primitives.edges.extremities).toEqual([{ name: "arrow" }]);
      const head = edgeStyle(sigma, "head");
      for (const edge of edges(sigma)) {
        expect(head(edge)).toBe(edge.layer === "funds" ? "arrow" : "none");
      }
    });

    it("shows the empty state for a case with no wallets", () => {
      setup({ index: bare });
      expect(screen.getByTestId("operation-map")).toHaveAttribute("data-state", "empty");
      expect(screen.getByText("This case has no wallets yet.")).toBeInTheDocument();
    });
  });

  describe("error", () => {
    it("shows why the case couldn't be read, instead of the map", () => {
      setup({ error: "bad front matter" });
      expect(screen.getByRole("alert")).toHaveTextContent(
        "The case couldn't be read: bad front matter",
      );
      expect(screen.getByTestId("operation-map")).toHaveAttribute("data-state", "error");
      expect(screen.getByTestId("operation-stage")).not.toBeVisible();
    });
  });

  describe("skin", () => {
    it("draws wallets, funds by tier and each role in its own colour", async () => {
      setup();
      const sigma = await drawn();
      for (const id of sigma.graph.nodes()) {
        expect(nodeStyle(sigma, "color")(node(sigma, id))).toBe(skin.node.rest);
      }
      const colour = edgeStyle(sigma, "color");
      const all = edges(sigma);
      expect(all.some((edge) => edge.layer === "payer")).toBe(true);
      for (const edge of all) {
        const layer = edge.layer as "funds" | "payer" | "signer" | "cosigner";
        expect(colour(edge)).toBe(layer === "funds" ? skin.tier.observed : skin.role[layer]);
      }
    });

    it("draws the selection, and every link touching it, in the active colours", async () => {
      setup({}, [HUB_ID]);
      const sigma = await drawn();
      expect(nodeStyle(sigma, "color")(node(sigma, HUB_ID))).toBe(skin.node.selected);
      const colour = edgeStyle(sigma, "color");
      for (const edge of edges(sigma)) {
        if (edge.from === HUB_ID || edge.to === HUB_ID) expect(colour(edge)).toBe(skin.edge.active);
      }
    });

    it("names each role in the legend in its colour", async () => {
      setup();
      await drawn();
      const item = screen.getByText("Paid the fee").closest("li") as HTMLElement;
      expect(item.querySelector('[data-testid="swatch"]')).toHaveAttribute(
        "data-token",
        "rolePayer",
      );
      expect(screen.queryByText("Signed")).not.toBeInTheDocument();
    });

    it("restyles on a new skin by installing its declaration, without starting sigma again", async () => {
      const { rerender } = setup();
      const sigma = await drawn();
      const next = skins[2] as SigmaSkin;
      const install = vi.spyOn(sigma as unknown as { setStyles: () => void }, "setStyles");
      rerender({ skin: next });
      await waitFor(() => expect(nodeStyle(sigma, "labelColor")({})).toBe(next.label.color));
      expect(install).toHaveBeenCalledTimes(1);
      expect(sigmas).toHaveLength(1);
      expect(sigma.killed).toBe(false);
    });

    // BW-06-25: a pan, a zoom, a hover or a clock tick redoes only the items it touches.
    it("never reads sigma's graph state, only each item's attributes and flags", async () => {
      setup();
      const sigma = await drawn();
      expect(dependencyOf(sigma.styles, "nodes")).not.toBe("graph-state");
      expect(dependencyOf(sigma.styles, "edges")).not.toBe("graph-state");
    });
  });

  describe("state and onStateChange", () => {
    it("a layer toggle reports the change and follows the state it's given", () => {
      const onStateChange = vi.fn();
      const { rerender } = setup({ onStateChange }, [], "fixed");
      const payers = screen.getByRole("button", { name: /Fee payers/ });
      expect(payers).toHaveAttribute("aria-pressed", "true");
      fireEvent.click(payers);
      expect(lastState(onStateChange).layers.payer).toBe(false);
      // Controlled: nothing changes until the owner passes the new state.
      expect(payers).toHaveAttribute("aria-pressed", "true");
      rerender({
        onStateChange,
        state: {
          ...defaultOperationMapState,
          layers: { ...defaultOperationMapState.layers, payer: false },
        },
      });
      expect(payers).toHaveAttribute("aria-pressed", "false");
    });

    it("keeps its own state when none is given", () => {
      setup({}, [], "own");
      const funds = screen.getByRole("button", { name: /Funds/ });
      fireEvent.click(funds);
      expect(funds).toHaveAttribute("aria-pressed", "false");
    });

    it("a layer the case has no links in can't be toggled", () => {
      setup();
      expect(screen.getByRole("button", { name: /^4\s*Co-signers/ })).toBeDisabled();
      expect(screen.getByRole("button", { name: /^3\s*Signers/ })).toBeDisabled();
    });

    it("a hidden layer's links go, and every wallet keeps its place", async () => {
      const { rerender } = setup();
      const sigma = await drawn();
      const visibility = () => edgeStyle(sigma, "visibility");
      const role = edges(sigma).find((edge) => edge.layer === "payer") as Record<string, unknown>;
      expect(visibility()(role)).toBe("visible");
      const before = { ...node(sigma, HUB_ID) };
      fireEvent.keyDown(screen.getByRole("application"), { key: "2" });
      await waitFor(() => expect(visibility()(role)).toBe("hidden"));
      expect(node(sigma, HUB_ID)).toMatchObject({ x: before.x, y: before.y });
      rerender({});
      expect(screen.queryByText("Paid the fee")).not.toBeInTheDocument();
    });
  });

  describe("the clock", () => {
    it("waits as ghosts what the cursor hasn't reached, in their places", async () => {
      setup({}, [], "harness", MIDWAY);
      const sigma = await drawn();
      const later = edges(sigma).find((edge) => (edge.first as number) > MIDWAY);
      const earlier = edges(sigma).find((edge) => (edge.first as number) <= MIDWAY);
      // The links' shader quiets those whose first flow is past its clock.
      expect(later && notReached(sigma, later)).toBe(true);
      expect(earlier && notReached(sigma, earlier)).toBe(false);
      expect(clockLayer(sigma).glsl).toContain("v_reveal > u_cursor");
      const waiting = sigma.graph.nodes().find((id) => (node(sigma, id).first as number) > MIDWAY);
      expect(waiting && nodeStyle(sigma, "opacity")(node(sigma, waiting))).toBeLessThan(0.1);
      expect(screen.getByText(/of 60 flows by the cursor/)).toBeInTheDocument();
    });

    it("a step moves the shared clock forward, and keeps no clock in the view's state", async () => {
      const onStateChange = vi.fn();
      const { store } = setup({ onStateChange }, [], "harness", MIDWAY);
      await drawn();
      fireEvent.click(screen.getByRole("button", { name: "Step forward" }));
      expect(store.getState().cursor).toBeGreaterThan(MIDWAY);
      expect(Object.keys(lastState(onStateChange)).sort()).toEqual(["layers", "positions"]);
    });

    it("follows the shared clock when another view moves it", async () => {
      const { store } = setup();
      const sigma = await drawn();
      const later = edges(sigma).find((edge) => (edge.first as number) > MIDWAY) as Record<
        string,
        unknown
      >;
      expect(notReached(sigma, later)).toBe(false);
      act(() => store.getState().setCursor(MIDWAY));
      await waitFor(() => expect(notReached(sigma, later)).toBe(true));
      expect(screen.getByRole("slider", { name: "Case clock" })).toHaveAttribute(
        "aria-valuenow",
        String(MIDWAY),
      );
    });

    it("restyles only when the clock reaches a wallet or a link, not on every move", async () => {
      const { store } = setup();
      const sigma = await drawn();
      const times = new Set<number>();
      for (const edge of edges(sigma)) if (edge.first !== null) times.add(edge.first as number);
      for (const id of sigma.graph.nodes()) {
        const { first } = node(sigma, id);
        if (first !== null) times.add(first as number);
      }
      const sorted = [...times].sort((a, b) => a - b);
      // The widest gap between two reveals, so the moves inside it reach nothing.
      let at = 0;
      for (let index = 1; index < sorted.length - 1; index++) {
        const gap = (sorted[index + 1] as number) - (sorted[index] as number);
        if (gap > (sorted[at + 1] as number) - (sorted[at] as number)) at = index;
      }
      const [start, end] = [sorted[at] as number, sorted[at + 1] as number];
      act(() => store.getState().setCursor(start));
      const told = () => nodesTold.mock.calls.length + edgesTold.mock.calls.length;
      sigma.scheduleRender.mockClear();
      const nodesTold = vi.spyOn(
        sigma as unknown as { setNodesState: () => void },
        "setNodesState",
      );
      const edgesTold = vi.spyOn(
        sigma as unknown as { setEdgesState: () => void },
        "setEdgesState",
      );
      for (const share of [0.2, 0.4, 0.6, 0.8]) {
        act(() => store.getState().setCursor(start + (end - start) * share));
      }
      expect(told()).toBe(0);
      expect(sigma.scheduleRender).not.toHaveBeenCalled();
      const clock = clockLayer(sigma).uniforms.at(-1)?.value;
      act(() => store.getState().setCursor(end));
      // A step moves the links' clock and asks for one frame: no link is sent to sigma again.
      expect(clockLayer(sigma).uniforms.at(-1)?.value).toBeGreaterThan(clock as number);
      expect(sigma.scheduleRender).toHaveBeenCalledTimes(1);
      expect(edgesTold).not.toHaveBeenCalled();
      // Only the wallets the clock reached: far fewer than the map holds.
      const wallets = nodesTold.mock.calls.flatMap((call) => (call as unknown as [string[]])[0]);
      expect(wallets.length).toBeLessThan(sigma.graph.nodes().length);
    });

    it("snaps the cursor to the last reveal at or before it", () => {
      expect(revealStep([10, 20, 30], null)).toBeNull();
      expect(revealStep([10, 20, 30], 5)).toBe(Number.NEGATIVE_INFINITY);
      expect(revealStep([10, 20, 30], 10)).toBe(10);
      expect(revealStep([10, 20, 30], 29.9)).toBe(20);
      expect(revealStep([10, 20, 30], 99)).toBe(30);
      expect(revealStep([], 5)).toBe(Number.NEGATIVE_INFINITY);
    });

    it("a forward move from another view sends comets; a move back sends none", async () => {
      const arc = vi.fn();
      const drawImage = vi.fn();
      const context = {
        drawImage,
        setTransform: vi.fn(),
        clearRect: vi.fn(),
        beginPath: vi.fn(),
        fill: vi.fn(),
        moveTo: vi.fn(),
        arc,
        fillStyle: "",
        globalAlpha: 1,
      };
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = (() => context) as never;
      try {
        const { store } = setup({}, [], "harness", MIDWAY);
        await drawn();
        act(() => store.getState().setCursor(MIDWAY - 3_600_000));
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(drawImage).not.toHaveBeenCalled();
        act(() => store.getState().setCursor(MIDWAY + 3_600_000));
        await waitFor(() => expect(drawImage).toHaveBeenCalled());
        expect(context.fillStyle).toBe(skin.edge.active);
        // Each kind of dot is drawn once and stamped: the arcs don't grow with the comets.
        expect(arc.mock.calls.length).toBeLessThanOrEqual(6);
        expect(drawImage.mock.calls.length).toBeGreaterThan(arc.mock.calls.length);
      } finally {
        HTMLCanvasElement.prototype.getContext = original;
      }
    });

    it("Play runs the shared clock forward on its own", async () => {
      const { store } = setup({}, [], "harness", MIDWAY);
      await drawn();
      fireEvent.click(screen.getByRole("button", { name: "Play replay" }));
      expect(screen.getByRole("button", { name: "Pause replay" })).toBeInTheDocument();
      await waitFor(() => expect(store.getState().cursor).toBeGreaterThan(MIDWAY + 60_000));
      fireEvent.click(screen.getByRole("button", { name: "Pause replay" }));
      expect(screen.getByRole("button", { name: "Play replay" })).toBeInTheDocument();
    });

    it("under reduced motion, the links just crossed light up in place of comets", async () => {
      vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce") }));
      try {
        setup({}, [], "harness", MIDWAY);
        const sigma = await drawn();
        expect(sigma.settings).toMatchObject({ zoomDuration: 0, inertiaDuration: 0 });
        const colour = edgeStyle(sigma, "color");
        const lit = edges(sigma).filter((edge) => colour(edge) === skin.edge.active);
        expect(lit.length).toBeGreaterThan(0);
        // Only links whose flows the cursor has reached.
        for (const edge of lit) expect(edge.first as number).toBeLessThanOrEqual(MIDWAY);
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it("the shared time window hides links with no flow inside it", async () => {
      const { store } = setup();
      const sigma = await drawn();
      const all = edges(sigma).filter((edge) => edge.layer === "funds");
      act(() => store.getState().setTimeWindow([MIDWAY, MIDWAY + 60_000]));
      await waitFor(() => {
        const visibility = edgeStyle(sigma, "visibility");
        const shown = all.filter((edge) => visibility(edge) === "visible");
        expect(shown.length).toBeLessThan(all.length);
        for (const edge of shown) {
          const times = edge.times as number[];
          expect(times.some((time) => time >= MIDWAY && time <= MIDWAY + 60_000)).toBe(true);
        }
      });
    });
  });

  describe("store", () => {
    it("a click selects; Shift adds; the empty canvas clears", async () => {
      const { store } = setup();
      const sigma = await drawn();
      const other = sigma.graph.nodes().find((id) => id !== HUB_ID) as string;
      const click = sigma.handlers.get("clickNode") as Handler;
      act(() => click({ node: other, event: { original: new MouseEvent("click") } }));
      expect(store.getState().selectedIds).toEqual([other]);
      act(() =>
        click({ node: HUB_ID, event: { original: new MouseEvent("click", { shiftKey: true }) } }),
      );
      expect(store.getState().selectedIds).toEqual([other, HUB_ID]);
      act(() => (sigma.handlers.get("clickStage") as Handler)({}));
      expect(store.getState().selectedIds).toEqual([]);
    });

    it("hover goes to the store and shows the tooltip; leaving clears both", async () => {
      const { store } = setup();
      const sigma = await drawn();
      act(() =>
        (sigma.handlers.get("enterNode") as Handler)({ node: HUB_ID, event: { x: 40, y: 50 } }),
      );
      expect(store.getState().hoveredId).toBe(HUB_ID);
      const tooltip = screen.getByTestId("viz-tooltip");
      expect(tooltip).toHaveTextContent("WAL-001");
      expect(tooltip).toHaveTextContent("First seen2026-06-01");
      act(() => (sigma.handlers.get("leaveNode") as Handler)({}));
      expect(store.getState().hoveredId).toBeNull();
      expect(screen.queryByTestId("viz-tooltip")).not.toBeInTheDocument();
    });

    it("arrow keys move a cursor between wallets, Enter selects it, Escape clears", async () => {
      const { store } = setup();
      await drawn();
      const stage = screen.getByRole("application");
      fireEvent.keyDown(stage, { key: "ArrowRight" });
      const cursor = store.getState().hoveredId;
      expect(cursor).not.toBeNull();
      fireEvent.keyDown(stage, { key: "Enter" });
      expect(store.getState().selectedIds).toEqual([cursor]);
      fireEvent.keyDown(stage, { key: "Escape" });
      expect(store.getState().selectedIds).toEqual([]);
    });

    it("camera keys reach the camera: F fits", async () => {
      setup();
      const sigma = await drawn();
      fireEvent.keyDown(screen.getByRole("application"), { key: "f" });
      expect(sigma.camera.animate).toHaveBeenCalled();
    });
  });

  describe("layout", () => {
    it("places every wallet with every link, whatever the clock and layers show", async () => {
      const { calls } = setup(
        { state: { layers: { ...defaultOperationMapState.layers, payer: false }, positions: {} } },
        [],
        "harness",
        MIDWAY,
      );
      await waitFor(() => expect(calls).toHaveLength(1));
      const sigma = await drawn();
      expect(calls[0]?.input.nodes).toHaveLength(sigma.graph.order);
      expect(calls[0]?.input.edges.length).toBe(sigma.graph.edges().length);
    });

    it("places only wallets without a position, and keeps the rest", async () => {
      const kept = { [HUB_ID]: { x: 7, y: 7 } };
      const onStateChange = vi.fn();
      const { calls } = setup({
        onStateChange,
        state: { ...defaultOperationMapState, positions: kept },
      });
      await waitFor(() => expect(calls).toHaveLength(1));
      expect(calls[0]?.kept).toEqual(kept);
      await waitFor(() => expect(onStateChange).toHaveBeenCalled());
      expect(lastState(onStateChange).positions[HUB_ID]).toEqual({ x: 7, y: 7 });
    });

    it("Re-layout is the one action that moves kept wallets", async () => {
      const onStateChange = vi.fn();
      setup({ onStateChange });
      await drawn();
      const before = lastState(onStateChange).positions[HUB_ID];
      fireEvent.click(screen.getByRole("button", { name: "Re-layout" }));
      await waitFor(() => expect(lastState(onStateChange).positions[HUB_ID]).not.toEqual(before));
    });

    it("shows a layout failure as an error", async () => {
      const layout: LayoutClient = {
        place: () => Promise.reject(new Error("worker died")),
        relayout: () => Promise.reject(new Error("worker died")),
        dispose: () => {},
      };
      setup({ layout });
      expect(await screen.findByRole("alert")).toHaveTextContent("worker died");
    });
  });

  describe("className", () => {
    it("lands on the root", () => {
      setup({ className: "panel-fill" });
      expect(screen.getByTestId("operation-map")).toHaveClass("panel-fill");
    });
  });

  it("stops sigma when it unmounts", async () => {
    setup();
    const sigma = await drawn();
    cleanup();
    expect(sigma.killed).toBe(true);
  });
});
