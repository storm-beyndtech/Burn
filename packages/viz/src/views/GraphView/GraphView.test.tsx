// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { buildIndex, type CaseIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { builtinThemes, type SigmaSkin, sigmaSkin } from "@burn/themes";
import { TooltipProvider } from "@burn/ui";
import {
  act,
  cleanup,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { promoterCase } from "../../../test/promoter-case";
import type { LayoutClient, LayoutInput, Positions } from "../../layout/layout";
import { dependencyOf, edgeLook, inkOf, nodeLook, rgba } from "../../parts/SigmaStage/looks";
import { createSelectionStore } from "../../store/selection";
import { defaultGraphViewState, GraphView, type GraphViewState } from "./GraphView";

// The first scene of the whole launch desk can take over a second on a busy machine. How fast it is
// is the perf harness's job.
configure({ asyncUtilTimeout: 10_000 });

// Counts the global projections, so a test can tell that selecting doesn't redo one (BW-06-23).
const projections = vi.hoisted(() => ({ global: 0 }));
vi.mock("../../projections/graph", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../projections/graph")>();
  return {
    ...original,
    projectGlobal: (...args: Parameters<typeof original.projectGlobal>) => {
      projections.global += 1;
      return original.projectGlobal(...args);
    },
  };
});

// jsdom has no WebGL: a stand-in records what GraphView hands sigma.
type Handler = (payload: unknown) => void;
type StyleFn = (attributes: Record<string, unknown>) => unknown;
const sigmas = vi.hoisted(() => [] as FakeSigma[]);
interface FakeSigma {
  graph: {
    order: number;
    hasNode(id: string): boolean;
    getNodeAttributes(id: string): Record<string, unknown>;
  };
  styles: unknown;
  primitives: unknown;
  nodeStates: Map<string, Record<string, boolean>>;
  edgeStates: Map<string, Record<string, boolean>>;
  handlers: Map<string, Handler>;
  camera: {
    getState(): { x: number; y: number; ratio: number; angle: number };
    animate: ReturnType<typeof vi.fn>;
  };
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
      this.primitives = options.primitives;
      this.settings = options.settings;
      sigmas.push(this as unknown as FakeSigma);
    }
    getMouseCaptor() {
      return { draggedEvents: 0 };
    }
    scheduleRender() {}
    setSetting(key: string, value: unknown) {
      (this.settings as Record<string, unknown>)[key] = value;
    }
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
    kill() {
      this.killed = true;
    }
    getCamera() {
      return this.camera;
    }
    graphToFramedGraph(point: { x: number; y: number }) {
      return point;
    }
    scaleSize(size: number) {
      return size;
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
  layerDashed: () => ({ name: "dashed", glsl: "", uniforms: [], attributes: [] }),
  sdfCircle: () => ({ name: "circle" }),
  pathLine: () => ({ name: "line" }),
  pathLoop: () => ({ name: "loop", segments: 32, glsl: "", uniforms: [], attributes: [] }),
}));

type Point = { x: number; y: number };
const CENTRE = "hypothesis:HYP-001";

/**
 * The worst-case fixture, loaded at run time: its module imports with `.ts` extensions, which the
 * viz package's type check doesn't allow, so the specifier stays out of the program.
 */
type WorstCase = {
  generateWorstCase(seed: number): Promise<{ files: Parameters<typeof buildIndex>[0] }>;
  LONG_NOTE_NAME: string;
};
const worstCase = () => {
  const specifier = "@burn/fixtures/worst-case";
  return import(/* @vite-ignore */ specifier) as Promise<WorstCase>;
};
let index: CaseIndex;
const skins = builtinThemes.map(sigmaSkin);
const skin = skins[0] as SigmaSkin;

beforeAll(async () => {
  index = buildIndex(await generateLaunchDesk(1));
  // The filter panel's slider measures itself; jsdom has no ResizeObserver.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

afterEach(() => {
  cleanup();
  sigmas.length = 0;
});

/** Places every node it's asked about on a row; records each request. */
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

const local: GraphViewState = { ...defaultGraphViewState, mode: "local", depth: 1 };

type Props = Parameters<typeof GraphView>[0];
/** `harness` keeps the state as an owner would; `fixed` never changes it; `own` gives none. */
type Holder = "harness" | "fixed" | "own";

type HarnessProps = {
  base: Omit<Props, "state" | "onStateChange">;
  given: GraphViewState | undefined;
  onStateChange: Props["onStateChange"];
  holder: Holder;
};

function Harness({ base, given, onStateChange, holder }: HarnessProps) {
  const [state, setState] = useState<GraphViewState>(given ?? local);
  let view: ReactNode;
  if (holder === "own") view = <GraphView {...base} />;
  else if (holder === "fixed")
    view = <GraphView {...base} state={given ?? local} {...(onStateChange && { onStateChange })} />;
  else
    view = (
      <GraphView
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

function setup(props: Partial<Props> = {}, selected = [CENTRE], holder: Holder = "harness") {
  const store = createSelectionStore();
  store.getState().select(selected);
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
function lastState(spy: ReturnType<typeof vi.fn>): GraphViewState {
  const state = spy.mock.lastCall?.[0];
  if (!state) throw new Error("no state reported");
  return state as GraphViewState;
}

const drawn = async () => {
  await waitFor(() => expect(sigmas).toHaveLength(1));
  const sigma = sigmas[0] as FakeSigma;
  // The view listens once sigma has started, a render later.
  await waitFor(() => expect(sigma.handlers.has("enterNode")).toBe(true));
  return sigma;
};
/** A node's display value for `key`, as sigma would draw it with the flags the view gave it. */
const nodeStyle =
  (sigma: FakeSigma, key: string): StyleFn =>
  (attributes) =>
    nodeLook(sigma.styles, attributes, sigma.nodeStates.get(attributes.id as string))[key];
const attributesOf = (sigma: FakeSigma, id: string) => sigma.graph.getNodeAttributes(id);

/** Opens the key and the counts, or closes them. */
const openKey = () => fireEvent.click(screen.getByRole("button", { name: "Key and counts" }));

describe("GraphView", () => {
  describe("index", () => {
    it("shows the loading state while the case loads", () => {
      setup({ index: null });
      const view = screen.getByTestId("graph-view");
      expect(view).toHaveAttribute("data-state", "loading");
      expect(view).toHaveAttribute("aria-busy", "true");
      expect(screen.getByText("Loading the case…")).toBeInTheDocument();
    });

    it("draws the selection's neighbourhood from the graph projection", async () => {
      setup();
      const sigma = await drawn();
      expect(sigma.graph.hasNode(CENTRE)).toBe(true);
      expect(screen.getByTestId("graph-view")).toHaveAttribute("data-state", "default");
      expect(screen.getByRole("application")).toHaveAccessibleName(
        expect.stringMatching(/^Knowledge graph: \d+ nodes, \d+ links\./),
      );
    });
  });

  describe("error", () => {
    it("shows why the case couldn't be read, instead of the graph", () => {
      setup({ error: "bad front matter" });
      expect(screen.getByRole("alert")).toHaveTextContent(
        "The case couldn't be read: bad front matter",
      );
      expect(screen.getByTestId("graph-view")).toHaveAttribute("data-state", "error");
      expect(screen.getByTestId("graph-stage")).not.toBeVisible();
    });
  });

  describe("skin", () => {
    it("colours nodes by kind and wallets by job, and the selection with its own colour", async () => {
      setup({ state: { ...defaultGraphViewState, mode: "global" } });
      const sigma = await drawn();
      const colour = nodeStyle(sigma, "color");
      const ink = (id: string) => inkOf(sigma.primitives, colour(attributesOf(sigma, id)));
      expect(ink(CENTRE)).toBe(rgba(skin.label.color));
      const other = (sigma.graph as unknown as { nodes(): string[] })
        .nodes()
        .find((id) => id !== CENTRE && attributesOf(sigma, id).kind !== "wallet") as string;
      const kind = attributesOf(sigma, other).kind as keyof SigmaSkin["kind"];
      expect(ink(other)).toBe(rgba(skin.kind[kind]));
      // Its paint names the job; the palette has the job's colour from the skin (BW-06-38).
      const paints = (sigma.graph as unknown as { nodes(): string[] })
        .nodes()
        .map((id) => attributesOf(sigma, id))
        .filter((node) => node.kind === "wallet" && String(node.paint).startsWith("job-"));
      expect(paints.length).toBeGreaterThan(0);
      for (const node of paints) {
        const job = String(node.paint).slice("job-".length) as keyof SigmaSkin["job"];
        expect(inkOf(sigma.primitives, colour(node))).toBe(rgba(skin.job[job]));
      }
      expect(nodeStyle(sigma, "labelColor")(attributesOf(sigma, other))).toBe(skin.label.color);
    });

    it("gives a transaction its wallet's colour, and money both ways the ember", async () => {
      setup({ state: { ...local, mode: "global" } }, []);
      const sigma = await drawn();
      const graph = sigma.graph as unknown as {
        nodes(): string[];
        neighbors(id: string): string[];
      };
      const nodes = graph.nodes().map((id) => {
        const { kind, paint } = attributesOf(sigma, id);
        return { id, kind, paint };
      });
      const jobs = nodes.filter(
        ({ kind, paint }) => kind === "tx" && String(paint).startsWith("job-"),
      );
      expect(jobs.length).toBeGreaterThan(0);
      for (const { id, paint } of jobs.slice(0, 200)) {
        expect(graph.neighbors(id).map((other) => attributesOf(sigma, other).paint)).toContain(
          paint,
        );
      }
      const colour = nodeStyle(sigma, "color");
      const both = nodes.find(({ kind, paint }) => kind === "wallet" && paint === "money");
      expect(both).toBeDefined();
      expect(inkOf(sigma.primitives, colour(attributesOf(sigma, both?.id ?? "")))).toBe(
        rgba(skin.edge.active),
      );
      openKey();
      expect(screen.getByText("Money both ways")).toBeVisible();
      expect(screen.getByText("Transaction, in its wallet's colour")).toBeVisible();
    });

    it("keeps its counts in the key, and writes on the graph only what the drawing would hide (BW-06-53)", async () => {
      setup({
        index: buildIndex(promoterCase().files),
        state: { ...defaultGraphViewState, mode: "global" },
      });
      await drawn();
      expect(screen.queryByTestId("graph-gaps")).not.toBeInTheDocument();
      expect(screen.queryByText(/\d+ nodes/)).not.toBeInTheDocument();
      // A screen reader hears them all the same, in the canvas's own name.
      expect(screen.getByTestId("graph-stage")).toHaveAccessibleName(/\d+ nodes, \d+ links/);
      openKey();
      expect(screen.getByTestId("graph-about")).toHaveTextContent(/\d+ nodes · \d+ links/);
      openKey();
      expect(screen.queryByTestId("graph-about")).not.toBeInTheDocument();
    });

    it("draws the money no signature backs in its own colour, dashed and fainter, and counts it", async () => {
      const reported = buildIndex(promoterCase(true).files);
      setup({ index: reported, state: { ...defaultGraphViewState, mode: "global" } });
      const sigma = await drawn();
      const { graph } = sigma as unknown as {
        graph: { mapEdges<T>(each: (id: string, edge: Record<string, unknown>) => T): T[] };
      };
      const funds = graph.mapEdges((_, edge) => edge).filter(({ paint }) => paint === "money");
      const looks = (tier: string) =>
        funds.filter((edge) => edge.tier === tier).map((edge) => edgeLook(sigma.styles, edge));
      expect(looks("reported")).toHaveLength(25);
      expect(looks("observed")).toHaveLength(92);
      expect(looks("reported")[0]).toMatchObject({ gapFill: 0 });
      expect(looks("observed")[0]).toMatchObject({ gapFill: 1 });
      const strongest = (tier: string) =>
        Math.max(...looks(tier).map(({ opacity }) => opacity as number));
      expect(strongest("reported")).toBeLessThan(strongest("observed"));
      expect(screen.getByTestId("graph-gaps")).toHaveTextContent(
        /^25 transfers reported, no signature$/,
      );
      openKey();
      expect(screen.getByText("Reported, no signature")).toBeVisible();
    });

    it("doesn't project the global graph again when the selection or the hover changes", async () => {
      const { store } = setup({ state: { ...defaultGraphViewState, mode: "global" } });
      await drawn();
      const before = projections.global;
      expect(before).toBeGreaterThan(0);
      act(() => store.getState().select([]));
      act(() => store.getState().hover(CENTRE));
      act(() => store.getState().select([CENTRE]));
      expect(projections.global).toBe(before);
    });

    it("repaints on a new skin without installing styles or starting sigma again", async () => {
      const { rerender } = setup();
      const sigma = await drawn();
      const attributes = attributesOf(sigma, CENTRE);
      const code = nodeStyle(sigma, "color")(attributes);
      const next = skins[2] as SigmaSkin;
      const install = vi.spyOn(sigma as unknown as { setStyles: () => void }, "setStyles");
      rerender({ skin: next });
      await waitFor(() => expect(inkOf(sigma.primitives, code)).toBe(rgba(next.label.color)));
      expect(nodeStyle(sigma, "color")(attributes)).toBe(code);
      expect(nodeStyle(sigma, "labelColor")(attributes)).toBe(next.label.color);
      expect(install).not.toHaveBeenCalled();
      expect(sigmas).toHaveLength(1);
      expect(sigma.killed).toBe(false);
    });
  });

  // BW-06-25: a pan, a zoom or a hover redoes only the items it touches.
  describe("styles and flags", () => {
    it("never reads sigma's graph state, only each item's attributes and flags", async () => {
      setup();
      const sigma = await drawn();
      expect(dependencyOf(sigma.styles, "nodes")).not.toBe("graph-state");
      expect(dependencyOf(sigma.styles, "edges")).not.toBe("graph-state");
    });

    it("lights a selected node's links and draws each tier's dash", async () => {
      setup();
      const sigma = await drawn();
      const graph = sigma.graph as unknown as {
        edges(): string[];
        getEdgeAttributes(id: string): Record<string, unknown>;
        extremities(id: string): string[];
      };
      const touching = graph.edges().find((id) => graph.extremities(id).includes(CENTRE));
      expect(touching).toBeDefined();
      const attributes = graph.getEdgeAttributes(touching as string);
      const look = edgeLook(sigma.styles, attributes, sigma.edgeStates.get(touching as string));
      // Its own colour, brighter: the ember for money, neutral for a plain link, or its weaker
      // tier's (BW-06-38).
      const own =
        attributes.paint === "money"
          ? skin.edge.active
          : attributes.paint === "link"
            ? skin.node.rest
            : skin.tier[attributes.tier as keyof typeof skin.tier];
      expect(inkOf(sigma.primitives, look.color)).toBe(rgba(own));
      expect(look.opacity).toBe(0.95);
      expect(look.gapFill).toBe(attributes.tier === "observed" ? 1 : 0);
      expect(look.size).toBe(1.5);
      const rest = edgeLook(sigma.styles, {
        ...attributes,
        tier: "derived",
        paint: "derived",
      });
      expect(rest).toMatchObject({ opacity: 0.6, dash: 5, gap: 4, gapFill: 0 });
      expect(inkOf(sigma.primitives, rest.color)).toBe(rgba(skin.tier.derived));
    });

    it("draws a dense graph by its key links, says so, and a hovered node with one to each it deals with (BW-06-58)", async () => {
      const { store } = setup({ state: { ...local, mode: "global" } }, []);
      const sigma = await drawn();
      expect(screen.getByText(/key links, hover for all/)).toBeInTheDocument();
      const graph = sigma.graph as unknown as {
        order: number;
        nodes(): string[];
        degree(id: string): number;
        edges(id?: string): string[];
        getEdgeAttributes(id: string): Record<string, unknown>;
      };
      const shown = (link: string) =>
        edgeLook(
          sigma.styles,
          graph.getEdgeAttributes(link),
          (sigma.edgeStates.get(link) ?? {}) as never,
        ).visibility;
      const visible = graph.edges().filter((link) => shown(link) === "visible");
      expect(visible.length).toBeGreaterThan(0);
      expect(visible.length).toBeLessThan(graph.order);
      const hub = graph.nodes().reduce((a, b) => (graph.degree(b) > graph.degree(a) ? b : a));
      expect(graph.edges(hub).some((link) => shown(link) === "hidden")).toBe(true);
      act(() => store.getState().hover(hub));
      await waitFor(() => expect(sigma.nodeStates.get(hub)?.hot).toBe(true));
      // Its links light up a slice a frame.
      const own = graph.edges(hub);
      await waitFor(() => expect(own.every((link) => sigma.edgeStates.has(link))).toBe(true), {
        timeout: 5_000,
      });
      const lit = own.filter((link) => shown(link) === "visible");
      const ends = lit.map((link) => {
        const { from, to } = graph.getEdgeAttributes(link);
        return from === hub ? to : from;
      });
      const all = (graph as unknown as { neighbors(id: string): string[] }).neighbors(hub);
      expect(own.length).toBeGreaterThan(all.length);
      // Drawn or not, they are lifted together: sigma draws each unbroken run in one call.
      expect(own.every((link) => sigma.edgeStates.get(link)?.active)).toBe(true);
      expect([...ends].sort()).toEqual([...all].sort());
      for (const link of lit) {
        const look = edgeLook(
          sigma.styles,
          graph.getEdgeAttributes(link),
          (sigma.edgeStates.get(link) ?? {}) as never,
        );
        expect(look).toMatchObject({ size: 1, opacity: 0.5 });
      }
      // Its name is written whole, and only it and its neighbours have one meanwhile (BW-06-48).
      // The fake layout is one long row: the panel has to be where the hub is.
      const { x, y } = attributesOf(sigma, hub) as unknown as { x: number; y: number };
      vi.spyOn(
        sigma as unknown as { graphToViewport(point: Point): Point },
        "graphToViewport",
      ).mockImplementation((point) => ({
        x: (point.x - x) * 10 + 200,
        y: (point.y - y) * 10 + 150,
      }));
      act(() => sigma.handlers.get("afterRender")?.({} as never));
      await waitFor(() => expect(sigma.nodeStates.get(hub)?.named).toBe(true));
      expect(sigma.nodeStates.get(hub)?.brief).toBeFalsy();
      const near = new Set([
        hub,
        ...(graph as unknown as { neighbors(id: string): string[] }).neighbors(hub),
      ]);
      const named = graph.nodes().filter((id) => sigma.nodeStates.get(id)?.named);
      expect(named.filter((id) => !near.has(id))).toEqual([]);
    });

    it("writes names once the graph is drawn, with nothing moved or hovered (BW-06-48)", async () => {
      setup();
      // With the first frame, which sigma draws before anyone can listen, and not a wait later.
      const waits = vi.spyOn(window, "setTimeout");
      const sigma = await drawn();
      await waitFor(() =>
        expect([...sigma.nodeStates.values()].some(({ named }) => named)).toBe(true),
      );
      expect(waits.mock.calls.filter(([, wait]) => wait === 120)).toEqual([]);
      waits.mockRestore();
    });

    it("tells sigma only about the items a hover changes once something is lit", async () => {
      const { store } = setup();
      const sigma = await drawn();
      const graph = sigma.graph as unknown as {
        nodes(): string[];
        neighbors(id: string): string[];
      };
      const [first, second] = graph.neighbors(CENTRE);
      act(() => store.getState().hover(first as string));
      await waitFor(() => expect(sigma.nodeStates.get(first as string)?.hot).toBe(true));
      const marked = vi.spyOn(sigma as unknown as { setNodesState: () => void }, "setNodesState");
      act(() => store.getState().hover(second as string));
      await waitFor(() => expect(sigma.nodeStates.get(second as string)?.hot).toBe(true));
      const told = marked.mock.calls.flatMap((call) => (call as unknown as [string[]])[0]);
      expect(told.length).toBeGreaterThan(0);
      expect(told.length).toBeLessThan(graph.nodes().length);
      expect(sigma.nodeStates.get(first as string)?.hot).toBe(false);
    });
  });

  describe("state and onStateChange", () => {
    it("reports a mode change and follows the state it's given", () => {
      const onStateChange = vi.fn();
      const { rerender } = setup({ onStateChange }, [CENTRE], "fixed");
      fireEvent.click(screen.getByRole("button", { name: "Global" }));
      expect(onStateChange).toHaveBeenLastCalledWith(expect.objectContaining({ mode: "global" }));
      // Controlled: nothing changes until the owner passes the new state.
      expect(screen.getByRole("button", { name: "Local" })).toHaveAttribute("aria-pressed", "true");
      rerender({ onStateChange, state: { ...local, mode: "global" } });
      expect(screen.getByRole("button", { name: "Global" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(screen.queryByRole("button", { name: "Depth 1" })).not.toBeInTheDocument();
    });

    it("keeps its own state when none is given", () => {
      setup({}, [CENTRE], "own");
      expect(screen.getByRole("button", { name: "Global" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      fireEvent.click(screen.getByRole("button", { name: "Local" }));
      expect(screen.getByRole("button", { name: "Local" })).toHaveAttribute("aria-pressed", "true");
      fireEvent.click(screen.getByRole("button", { name: "Depth 3" }));
      expect(screen.getByRole("button", { name: "Depth 3" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    });

    it("opens the filter panel, and a filter change lands in the state", () => {
      const onStateChange = vi.fn();
      setup({ onStateChange, state: { ...local, panelOpen: true } });
      expect(screen.getByRole("button", { name: "Filters" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      fireEvent.click(screen.getByRole("checkbox", { name: /^Wallet/ }));
      const next = lastState(onStateChange);
      expect(next.filters.nodeKinds).not.toContain("wallet");
      expect(next.filters.nodeKinds).toContain("note");
    });

    it("counts filters on the Filters button", () => {
      setup({ state: { ...local, filters: { ...local.filters, tiers: ["observed"] } } });
      expect(screen.getByRole("button", { name: "Filters (1 on)" })).toBeInTheDocument();
    });

    it("shows the empty state in local mode with nothing selected, and offers the whole graph", () => {
      const onStateChange = vi.fn();
      setup({ onStateChange }, []);
      expect(screen.getByTestId("graph-view")).toHaveAttribute("data-state", "empty");
      fireEvent.click(screen.getByRole("button", { name: "Show the whole graph" }));
      expect(onStateChange).toHaveBeenLastCalledWith(expect.objectContaining({ mode: "global" }));
    });

    it("shows the empty state when nothing passes the filters", () => {
      setup({ state: { ...local, filters: { ...local.filters, nodeKinds: [], edgeKinds: [] } } }, [
        "wallet:none",
      ]);
      expect(screen.getByTestId("graph-view")).toHaveAttribute("data-state", "empty");
    });
  });

  describe("store", () => {
    it("a click selects; Shift adds; the empty canvas clears", async () => {
      const { store } = setup();
      const sigma = await drawn();
      const other = (sigma.graph as unknown as { nodes(): string[] })
        .nodes()
        .find((id) => id !== CENTRE) as string;
      const click = sigma.handlers.get("clickNode") as Handler;
      act(() => click({ node: other, event: { original: new MouseEvent("click") } }));
      expect(store.getState().selectedIds).toEqual([other]);
      act(() =>
        click({ node: CENTRE, event: { original: new MouseEvent("click", { shiftKey: true }) } }),
      );
      expect(store.getState().selectedIds).toEqual([other, CENTRE]);
      act(() => (sigma.handlers.get("clickStage") as Handler)({ event: { x: 0, y: 0 } }));
      expect(store.getState().selectedIds).toEqual([]);
    });

    it("hover goes to the store and shows the tooltip; leaving clears both", async () => {
      const { store } = setup();
      const sigma = await drawn();
      act(() =>
        (sigma.handlers.get("enterNode") as Handler)({ node: CENTRE, event: { x: 40, y: 50 } }),
      );
      expect(store.getState().hoveredId).toBe(CENTRE);
      expect(screen.getByTestId("viz-tooltip")).toHaveTextContent("Common control of the desk");
      act(() => (sigma.handlers.get("leaveNode") as Handler)({}));
      expect(store.getState().hoveredId).toBeNull();
      expect(screen.queryByTestId("viz-tooltip")).not.toBeInTheDocument();
    });

    it("keeps where the analyst drops a node, and moves nothing else", async () => {
      const onStateChange = vi.fn();
      setup({ onStateChange });
      const sigma = await drawn();
      const graph = sigma.graph as unknown as {
        mergeNodeAttributes(id: string, attributes: object): void;
      };
      const before = lastState(onStateChange).positions;
      graph.mergeNodeAttributes(CENTRE, { x: 1234, y: -56 });
      act(() =>
        (sigma.handlers.get("nodeDragEnd") as Handler)({
          node: CENTRE,
          allDraggedNodes: [CENTRE],
        }),
      );
      const { positions } = lastState(onStateChange);
      expect(positions).toEqual({ ...before, [CENTRE]: { x: 1234, y: -56 } });
    });

    type Drawn = {
      mergeNodeAttributes(id: string, attributes: object): void;
      neighbors(id: string): string[];
    };
    /** Drags the centre far to one side and lets go. */
    const dragCentre = (sigma: FakeSigma) => {
      const told = { node: CENTRE, allDraggedNodes: [CENTRE] };
      act(() => (sigma.handlers.get("nodeDragStart") as Handler)(told));
      (sigma.graph as unknown as Drawn).mergeNodeAttributes(CENTRE, { x: 900, y: 0 });
      act(() => (sigma.handlers.get("nodeDrag") as Handler)(told));
      act(() => (sigma.handlers.get("nodeDragEnd") as Handler)(told));
    };

    it("brings what is linked along with a dragged node, and keeps where it all settles", async () => {
      const onStateChange = vi.fn();
      setup({ onStateChange });
      const sigma = await drawn();
      const before = lastState(onStateChange).positions;
      const [near] = (sigma.graph as unknown as Drawn).neighbors(CENTRE) as [string];
      dragCentre(sigma);
      await waitFor(
        () => {
          const { positions } = lastState(onStateChange);
          expect(positions[CENTRE]).toEqual({ x: 900, y: 0 });
          expect(positions[near]?.x).toBeGreaterThan((before[near]?.x ?? 0) + 50);
          // Settled: what is drawn is what is kept.
          expect(attributesOf(sigma, near).x).toBe(positions[near]?.x);
        },
        { timeout: 10_000 },
      );
    }, 15_000);

    it("Re-layout ends the settling, and its places stand", async () => {
      const onStateChange = vi.fn();
      setup({ onStateChange });
      const sigma = await drawn();
      dragCentre(sigma);
      fireEvent.click(screen.getByRole("button", { name: "Re-layout" }));
      await waitFor(() => expect(lastState(onStateChange).positions[CENTRE]?.y).toBe(0));
      await waitFor(() => expect(lastState(onStateChange).positions[CENTRE]?.x).toBeLessThan(1));
      const { positions } = lastState(onStateChange);
      await act(() => new Promise((resolve) => setTimeout(resolve, 120)));
      expect(lastState(onStateChange).positions).toEqual(positions);
      for (const [id, at] of Object.entries(positions)) {
        if (sigma.graph.hasNode(id)) expect(attributesOf(sigma, id)).toMatchObject(at);
      }
    });

    it("under reduced motion what follows arrives at once, when the node is dropped", async () => {
      vi.stubGlobal("matchMedia", () => ({
        matches: true,
        addEventListener() {},
        removeEventListener() {},
      }));
      try {
        const onStateChange = vi.fn();
        setup({ onStateChange });
        const sigma = await drawn();
        const before = lastState(onStateChange).positions;
        const [near] = (sigma.graph as unknown as Drawn).neighbors(CENTRE) as [string];
        dragCentre(sigma);
        const { positions } = lastState(onStateChange);
        expect(positions[near]?.x).toBeGreaterThan((before[near]?.x ?? 0) + 50);
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it("colours a link that isn't money by the job of the wallet it is about", async () => {
      setup({ state: { ...local, mode: "global" } }, []);
      const sigma = await drawn();
      const graph = sigma.graph as unknown as {
        edges(): string[];
        extremities(id: string): string[];
        getEdgeAttributes(id: string): Record<string, unknown>;
      };
      const paints = graph.edges().map((id) => {
        const { paint, tier } = graph.getEdgeAttributes(id);
        return {
          paint,
          tier,
          ends: graph.extremities(id).map((n) => attributesOf(sigma, n).paint),
        };
      });
      const roles = paints.filter(({ paint }) => String(paint).startsWith("job-"));
      expect(roles.length).toBeGreaterThan(0);
      for (const { paint, tier, ends } of roles) {
        expect(tier).toBe("observed");
        expect(ends).toContain(paint);
        // Orange is money's alone.
        expect(["job-money-in", "job-collects", "job-end-of-trail"]).toContain(paint);
      }
    });

    it("draws again when its panel changes size, and not for the size it has or for none", async () => {
      const told: (() => void)[] = [];
      vi.stubGlobal(
        "ResizeObserver",
        class {
          constructor(tell: () => void) {
            told.push(tell);
          }
          observe() {}
          unobserve() {}
          disconnect() {}
        },
      );
      try {
        setup();
        const sigma = await drawn();
        const draw = vi.spyOn(sigma as unknown as { scheduleRender(): void }, "scheduleRender");
        for (const tell of told) tell();
        expect(draw).not.toHaveBeenCalled();
        vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(400);
        vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(300);
        const size = vi.spyOn(sigma as unknown as { getDimensions(): object }, "getDimensions");
        size.mockReturnValue({ width: 400, height: 300 });
        for (const tell of told) tell();
        expect(draw).not.toHaveBeenCalled();
        size.mockReturnValue({ width: 390, height: 300 });
        for (const tell of told) tell();
        expect(draw).toHaveBeenCalled();
      } finally {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
      }
    });

    it("a hover from another view lights the node and quiets the rest", async () => {
      const { store } = setup();
      const sigma = await drawn();
      const nodes = (sigma.graph as unknown as { nodes(): string[] }).nodes();
      const ink = (id: string) =>
        inkOf(sigma.primitives, nodeStyle(sigma, "color")(attributesOf(sigma, id)));
      act(() => store.getState().hover(CENTRE));
      await waitFor(() => expect(sigma.nodeStates.get(CENTRE)?.hot).toBe(true));
      // It is also the selection, which keeps its colour under a hover.
      expect(ink(CENTRE)).toBe(rgba(skin.label.color));
      const far = nodes.find(
        (id) =>
          id !== CENTRE &&
          !(sigma.graph as unknown as { areNeighbors(a: string, b: string): boolean }).areNeighbors(
            id,
            CENTRE,
          ),
      );
      if (far) expect(ink(far)).toBe(rgba(skin.edge.rest));
    });

    it("arrow keys move a cursor between nodes, Enter selects it, Escape clears", async () => {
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
    it("places only the nodes without a position, and keeps the rest", async () => {
      const kept = { [CENTRE]: { x: 7, y: 7 } };
      const onStateChange = vi.fn();
      const { calls } = setup({ onStateChange, state: { ...local, positions: kept } });
      await waitFor(() => expect(calls).toHaveLength(1));
      expect(calls[0]?.kept).toEqual(kept);
      await waitFor(() => expect(onStateChange).toHaveBeenCalled());
      const next = lastState(onStateChange);
      expect(next.positions[CENTRE]).toEqual({ x: 7, y: 7 });
      expect(calls[0]?.input.nodes.length).toBeGreaterThan(1);
    });

    it("asks nothing of the layout when every node has a position", async () => {
      const { calls } = setup();
      await drawn();
      fireEvent.click(screen.getByRole("button", { name: "Depth 2" }));
      await waitFor(() => expect(calls).toHaveLength(2));
      await waitFor(() =>
        expect(screen.getByTestId("graph-view")).toHaveAttribute("aria-busy", "false"),
      );
      // Depth 1 is inside depth 2, so every node it shows already has a place.
      fireEvent.click(screen.getByRole("button", { name: "Depth 1" }));
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(calls).toHaveLength(2);
    });

    it("Re-layout is the one action that moves kept nodes", async () => {
      const onStateChange = vi.fn();
      setup({ onStateChange });
      await drawn();
      const before = lastState(onStateChange).positions[CENTRE];
      fireEvent.click(screen.getByRole("button", { name: "Re-layout" }));
      await waitFor(() => expect(lastState(onStateChange).positions[CENTRE]).not.toEqual(before));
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
      expect(screen.getByTestId("graph-view")).toHaveClass("panel-fill");
    });
  });

  it("keeps sigma's own zoom and glide still under reduced motion", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce") }));
    try {
      setup();
      const sigma = await drawn();
      expect(sigma.settings).toMatchObject({
        zoomDuration: 0,
        inertiaDuration: 0,
        doubleClickZoomingDuration: 0,
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("draws the worst-case fixture, its 120-character note name cut short on the canvas", async () => {
    const { generateWorstCase, LONG_NOTE_NAME } = await worstCase();
    const worst = buildIndex((await generateWorstCase(1)).files);
    setup({ index: worst, state: { ...defaultGraphViewState } }, []);
    const sigma = await drawn();
    const long = (sigma.graph as unknown as { nodes(): string[] })
      .nodes()
      .find((id) => worst.graph.getNodeAttribute(id, "label") === LONG_NOTE_NAME) as string;
    expect(long).toBeDefined();
    const label = nodeStyle(sigma, "label")(attributesOf(sigma, long)) as string;
    expect(label.length).toBeLessThan(LONG_NOTE_NAME.length);
    expect(label.endsWith("…")).toBe(true);
    act(() => (sigma.handlers.get("enterNode") as Handler)({ node: long, event: { x: 1, y: 1 } }));
    expect(screen.getByTestId("viz-tooltip")).toHaveTextContent(LONG_NOTE_NAME);
  });

  it("stops sigma when it unmounts", async () => {
    setup();
    const sigma = await drawn();
    cleanup();
    expect(sigma.killed).toBe(true);
  });
});
