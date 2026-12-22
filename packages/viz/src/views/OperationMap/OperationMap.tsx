import type { CaseIndex, Tier } from "@burn/case-model";
import type { SigmaSkin } from "@burn/themes";
import {
  IconButton,
  Legend,
  type LegendItem,
  Toolbar,
  ToolbarGroup,
  VisuallyHidden,
} from "@burn/ui";
import Graph from "graphology";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Sigma from "sigma";
import { extremityArrow, layerDashed, pathLine, pathLoop } from "sigma/rendering";
import { createLayoutClient, type LayoutClient, type Positions } from "../../layout/layout";
import { CameraControls, cameraActions, cameraKey } from "../../parts/Camera";
import { Scrubber } from "../../parts/Scrubber";
import { VizTooltip } from "../../parts/VizTooltip";
import { type OperationProjection, projectOperation } from "../../projections/operation";
import {
  type SelectionStore,
  selection as sessionSelection,
  useSelection,
} from "../../store/selection";
import styles from "./OperationMap.module.css";
import { createReplay, type ReplayEvent } from "./replay";

/** A colour token name, as the legend takes it. */
type ColorToken = LegendItem["token"];

/** The map's layers: the value that moved, and the three roles a wallet plays for another. */
export type OperationLayer = "funds" | "payer" | "signer" | "cosigner";
export const operationLayers: readonly OperationLayer[] = ["funds", "payer", "signer", "cosigner"];

/** OperationMap's UI state: plain data, kept by the view state store (BW-06-02) under its stateKey. */
export interface OperationMapState {
  /** Which layers are drawn. A hidden layer's wallets keep their places. */
  layers: Record<OperationLayer, boolean>;
  /** Laid-out positions by wallet id: presentation state, never written to the case. */
  positions: Positions;
}

export const defaultOperationMapState: OperationMapState = {
  layers: { funds: true, payer: true, signer: true, cosigner: true },
  positions: {},
};

export type OperationMapProps = {
  /** The case's knowledge-graph index; null while the case loads. */
  index: CaseIndex | null;
  /** Why the case couldn't be read. Shown instead of the map. */
  error?: string | null;
  /** Colours and label type from the active theme (BW-06-07). A new skin recolours in place. */
  skin: SigmaSkin;
  /** Controlled state, from the view state store; the view keeps its own when absent. */
  state?: OperationMapState;
  onStateChange?: (next: OperationMapState) => void;
  /** The selection every view shares, with the replay's clock; the session's store by default. */
  store?: SelectionStore;
  /** Places wallets off the main thread; a worker-backed client by default. */
  layout?: LayoutClient;
  className?: string;
};

const LAYER_LABEL: Record<OperationLayer, string> = {
  funds: "Funds",
  payer: "Fee payers",
  signer: "Signers",
  cosigner: "Co-signers",
};
type Role = Exclude<OperationLayer, "funds">;
/** The legend names a role's line by what the wallet did. */
const LAYER_LINK: Record<Role, string> = {
  payer: "Paid the fee",
  signer: "Signed",
  cosigner: "Co-signed",
};
/** Each role's colour token, as the skin reads it (BW-06-22). */
const ROLE_TOKEN: Record<Role, ColorToken> = {
  payer: "rolePayer",
  signer: "roleSigner",
  cosigner: "roleCosigner",
};
const TIER_LINK: Record<Tier, string> = {
  observed: "Observed funds",
  derived: "Derived funds",
  hypothesis: "Hypothesis funds",
};
const TIER_TOKEN: Record<Tier, ColorToken> = {
  observed: "evidenceObserved",
  derived: "evidenceDerived",
  hypothesis: "evidenceHypothesis",
};
/** The surest tier first: a link is as sure as the surest flow it carries. */
const TIER_RANK: Record<Tier, number> = { observed: 0, derived: 1, hypothesis: 2 };
/** 09-visualization: solid observed, dashed derived, dotted hypothesis. Lengths in CSS pixels. */
const TIER_DASH: Record<Tier, { dash: number; gap: number; solid: boolean }> = {
  observed: { dash: 4, gap: 3, solid: true },
  derived: { dash: 5, gap: 4, solid: false },
  hypothesis: { dash: 1.5, gap: 3, solid: false },
};

/** One pass of the whole case, as the replay's clock runs (rugburn-client `case-workstation.tsx`). */
export const REPLAY_MS = 16_000;
/** A comet's run along one link while playing, and a quiet dot's after a step or scrub. */
const SPARK_MS = 650;
const QUIET_MS = 1100;
/** At most this many comets start on one move; a jump across the case shows a sample. */
const SPARKS_PER_MOVE = 160;
/** Under reduced motion, links whose flows the cursor crossed in this share of the case stay lit. */
const TRAIL_SHARE = QUIET_MS / REPLAY_MS;

/** How quiet a wallet or link still to come is: the replay's map values. */
const FUTURE_NODE = 0.07;
const FUTURE_EDGE = 0.035;

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

/** Labels longer than this end in an ellipsis on the canvas; the tooltip has the rest. */
const LABEL_CHARS = 20;
const shortLabel = (label: string) =>
  label.length > LABEL_CHARS ? `${label.slice(0, LABEL_CHARS - 1).trimEnd()}…` : label;

const day = (time: number) => new Date(time).toISOString().slice(0, 10);
const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

/** One drawn link: a summed funds total, or a role between two wallets. */
interface MapEdge {
  id: string;
  layer: OperationLayer;
  from: string;
  to: string;
  /** For funds: the surest tier among its flows. Roles have none. */
  tier: Tier | null;
  /** Its first flow's time; null when none is dated. */
  first: number | null;
  /** Every dated flow's time, sorted, for the shared time window. */
  times: readonly number[];
}

interface MapData {
  wallets: { id: string; label: string; first: number | null }[];
  edges: MapEdge[];
  /** The funds edge each flow belongs to. */
  edgeOfFlow: Map<string, string>;
  /** Dated flows, for the clock and the comets. */
  flowEvents: ReplayEvent[];
  flowCount: number;
}

/** Turns the operation projection into the map's wallets and links. */
function mapData(operation: OperationProjection): MapData {
  const wallets = [...operation.entities.values()]
    .filter((entity) => entity.kind === "wallet")
    .map((entity) => ({ id: entity.id, label: entity.label }));
  const funds = new Map<string, MapEdge & { times: number[] }>();
  const edgeOfFlow = new Map<string, string>();
  const txTime = new Map<string, number>();
  const flowEvents: ReplayEvent[] = [];
  for (const flow of operation.flows.values()) {
    const id = `funds:${flow.from}->${flow.to}:${flow.asset}`;
    let edge = funds.get(id);
    if (!edge) {
      edge = {
        id,
        layer: "funds",
        from: flow.from,
        to: flow.to,
        tier: flow.tier,
        first: null,
        times: [],
      };
      funds.set(id, edge);
    }
    edgeOfFlow.set(flow.id, id);
    if (TIER_RANK[flow.tier] < TIER_RANK[edge.tier as Tier]) edge.tier = flow.tier;
    if (flow.time === null) continue;
    edge.times.push(flow.time);
    if (edge.first === null || flow.time < edge.first) edge.first = flow.time;
    flowEvents.push({ id: flow.id, from: flow.from, to: flow.to, time: flow.time });
    if (flow.tx !== null) {
      const seen = txTime.get(flow.tx);
      if (seen === undefined || flow.time < seen) txTime.set(flow.tx, flow.time);
    }
  }
  for (const edge of funds.values()) edge.times.sort((a, b) => a - b);
  const roles: MapEdge[] = [];
  for (const role of operation.roles.values()) {
    const times = role.txs
      .map((tx) => txTime.get(tx))
      .filter((time): time is number => time !== undefined)
      .sort((a, b) => a - b);
    roles.push({
      id: role.id,
      layer: role.role,
      from: role.from,
      to: role.to,
      tier: null,
      first: times[0] ?? null,
      times,
    });
  }
  const edges = [...funds.values(), ...roles];
  // A wallet shows from its first dated link on; one with none shows throughout.
  const first = new Map<string, number>();
  for (const edge of edges) {
    if (edge.first === null) continue;
    for (const end of [edge.from, edge.to]) {
      const seen = first.get(end);
      if (seen === undefined || edge.first < seen) first.set(end, edge.first);
    }
  }
  return {
    wallets: wallets.map((wallet) => ({ ...wallet, first: first.get(wallet.id) ?? null })),
    edges,
    edgeOfFlow,
    flowEvents,
    flowCount: operation.flows.size,
  };
}

/** The link has a flow inside the shared time window, or no dated flow to judge by. */
function inWindow(edge: MapEdge, window: readonly [number, number] | null) {
  if (!window || edge.times.length === 0) return true;
  const [from, to] = window;
  // Binary search for the first time at or after the window's start.
  let low = 0;
  let high = edge.times.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((edge.times[middle] as number) < from) low = middle + 1;
    else high = middle;
  }
  return low < edge.times.length && (edge.times[low] as number) <= to;
}

/** The look the canvas draws with: rebuilt when the skin, selection, hover, time or layers change. */
interface Look {
  skin: SigmaSkin;
  selected: ReadonlySet<string>;
  hovered: string | null;
  /** The hovered wallet and its neighbours; everything else is quiet while something is hovered. */
  lit: ReadonlySet<string> | null;
  /**
   * The time of the last reveal at or before the cursor (see `revealStep`), so the look changes
   * only when a wallet or link is reached, not on every frame of the clock; null shows everything.
   */
  cursor: number | null;
  layers: Record<OperationLayer, boolean>;
  window: readonly [number, number] | null;
  /** Links the cursor just crossed, lit in place of comets under reduced motion. */
  trail: ReadonlySet<string>;
}

type NodeAttributes = {
  id: string;
  x: number;
  y: number;
  label: string;
  degree: number;
  first: number | null;
};
type EdgeAttributes = MapEdge;

const ahead = (first: number | null, cursor: number | null) =>
  cursor !== null && first !== null && first > cursor;

/**
 * The cursor snapped back to the last of `times` at or before it, or below them all when it is
 * before the first. `ahead` gives the same answer for every one of `times` either way, so a look
 * built on the snapped value changes only when the clock reaches one of them.
 */
export function revealStep(times: readonly number[], cursor: number | null): number | null {
  if (cursor === null) return null;
  let low = 0;
  let high = times.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((times[middle] as number) <= cursor) low = middle + 1;
    else high = middle;
  }
  return low === 0 ? Number.NEGATIVE_INFINITY : (times[low - 1] as number);
}

function nodeStyles(look: Look) {
  const { skin, selected, hovered, lit, cursor } = look;
  const id = (attributes: NodeAttributes) => attributes.id;
  const colourOf = (attributes: NodeAttributes) => {
    if (id(attributes) === hovered) return skin.node.hovered;
    if (selected.has(id(attributes))) return skin.node.selected;
    if (lit && !lit.has(id(attributes))) return skin.edge.rest;
    return skin.node.rest;
  };
  return {
    x: { attribute: "x" },
    y: { attribute: "y" },
    label: (attributes: NodeAttributes) => shortLabel(attributes.label),
    size: (attributes: NodeAttributes) =>
      2 + 0.6 * Math.log2(1 + attributes.degree) + (selected.has(id(attributes)) ? 1.5 : 0),
    color: colourOf,
    // A wallet the replay hasn't reached is a ghost in its place, so nothing moves as time runs.
    opacity: (attributes: NodeAttributes) =>
      selected.has(id(attributes)) || id(attributes) === hovered
        ? 1
        : ahead(attributes.first, cursor)
          ? FUTURE_NODE
          : 1,
    zIndex: (attributes: NodeAttributes) =>
      id(attributes) === hovered
        ? 3
        : selected.has(id(attributes))
          ? 2
          : lit?.has(id(attributes))
            ? 1
            : 0,
    depth: (attributes: NodeAttributes) =>
      id(attributes) === hovered || selected.has(id(attributes)) ? "topNodes" : "nodes",
    labelColor: skin.label.color,
    labelFont: skin.label.font,
    labelSize: skin.label.size,
    labelVisibility: (attributes: NodeAttributes) =>
      selected.has(id(attributes)) || lit?.has(id(attributes))
        ? "visible"
        : lit || ahead(attributes.first, cursor)
          ? "hidden"
          : "auto",
    backdropVisibility: "hidden",
    visibility: "visible",
  } as const;
}

function edgeStyles(look: Look) {
  const { skin, selected, lit, hovered, cursor, layers, window, trail } = look;
  const touches = (edge: EdgeAttributes) =>
    selected.has(edge.from) ||
    selected.has(edge.to) ||
    (hovered !== null && (edge.from === hovered || edge.to === hovered));
  const active = (edge: EdgeAttributes) => touches(edge) || trail.has(edge.id);
  const colour = (edge: EdgeAttributes) =>
    active(edge)
      ? skin.edge.active
      : edge.layer === "funds"
        ? skin.tier[edge.tier ?? "observed"]
        : skin.role[edge.layer];
  const dash = (edge: EdgeAttributes) => TIER_DASH[edge.tier ?? "observed"];
  return {
    size: (edge: EdgeAttributes) => (active(edge) ? 1.5 : edge.layer === "funds" ? 1 : 0.75),
    color: colour,
    opacity: (edge: EdgeAttributes) => {
      if (ahead(edge.first, cursor)) return FUTURE_EDGE;
      if (active(edge)) return 1;
      if (lit) return 0.2;
      // Funds carry the story; roles are context, as the replay's quiet layers are.
      return edge.layer === "funds" ? 0.55 : 0.35;
    },
    depth: (edge: EdgeAttributes) => (active(edge) ? "topEdges" : "edges"),
    // Funds point the way the value went; a role is a relation, not a movement.
    head: (edge: EdgeAttributes) => (edge.layer === "funds" ? "arrow" : "none"),
    dash: (edge: EdgeAttributes) => dash(edge).dash,
    gap: (edge: EdgeAttributes) => dash(edge).gap,
    // A solid tier fills its gaps with its own colour; the others leave them empty.
    gapColor: (edge: EdgeAttributes) => (dash(edge).solid ? colour(edge) : "rgba(0, 0, 0, 0)"),
    visibility: (edge: EdgeAttributes) =>
      layers[edge.layer] && inWindow(edge, window) ? "visible" : "hidden",
  } as const;
}

const primitives = {
  edges: {
    paths: [pathLine(), pathLoop()],
    extremities: [extremityArrow({ lengthRatio: 4, widthRatio: 3.5 })],
    variables: {
      dash: { type: "number", default: 4 },
      gap: { type: "number", default: 3 },
      gapColor: { type: "color", default: "rgba(0, 0, 0, 0)" },
    },
    layers: [
      layerDashed({
        dashSize: { attribute: "dash", default: 4 },
        gapSize: { attribute: "gap", default: 3 },
        gapColor: { attribute: "gapColor" },
      }),
    ],
  },
} as const;

const stylesFor = (look: Look) =>
  ({ nodes: nodeStyles(look), edges: edgeStyles(look) }) as unknown as NonNullable<
    ConstructorParameters<typeof Sigma>[2]
  >["styles"];

/** The wallet nearest the cursor's screen point in an arrow key's direction, or null. */
function nearestInDirection(
  from: { x: number; y: number },
  points: Iterable<[string, { x: number; y: number }]>,
  key: string,
): string | null {
  const direction = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[
    key
  ];
  if (!direction) return null;
  const [dx, dy] = direction as [number, number];
  let best: string | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const [id, point] of points) {
    const along = (point.x - from.x) * dx + (point.y - from.y) * dy;
    if (along <= 0) continue;
    const across = Math.abs((point.x - from.x) * dy - (point.y - from.y) * dx);
    const score = along + 2 * across;
    if (score < bestScore) {
      bestScore = score;
      best = id;
    }
  }
  return best;
}

/** A comet along one funds link, drawn on the overlay canvas above sigma's. */
interface Spark {
  from: string;
  to: string;
  start: number;
  /** Playing: a streak. A step or scrub: one calm dot. */
  flame: boolean;
}

/**
 * The operation map, ported from the replay's map (09-visualization): wallets, the value that
 * moved between them and the roles they played, with the replay's clock. Drawn by sigma.js from
 * the operation projection; it reads and writes the shared selection, so a wallet picked here is
 * picked in the graph, the timeline and the Inspector.
 *
 * The clock never moves a wallet: a wallet or link the cursor hasn't reached waits as a ghost in
 * its place. Playing runs a comet along each flow the cursor crosses; under reduced motion the
 * links just crossed light up instead, so the order still shows without particles.
 */
export function OperationMap({
  index,
  error = null,
  skin,
  state: controlled,
  onStateChange,
  store = sessionSelection,
  layout: givenLayout,
  className,
}: OperationMapProps) {
  const [own, setOwn] = useState(defaultOperationMapState);
  const state = controlled ?? own;
  const stateRef = useRef(state);
  stateRef.current = state;
  const setState = useCallback(
    (update: (previous: OperationMapState) => OperationMapState) => {
      const next = update(stateRef.current);
      stateRef.current = next;
      if (!controlled) setOwn(next);
      onStateChange?.(next);
    },
    [controlled, onStateChange],
  );
  const selectedIds = useSelection((s) => s.selectedIds, store);
  const hoveredId = useSelection((s) => s.hoveredId, store);
  const sharedWindow = useSelection((s) => s.timeWindow, store);

  // Nothing to project while the case is loading or couldn't be read.
  const data = useMemo(
    () => (index && !error ? mapData(projectOperation(index).current) : null),
    [index, error],
  );
  // The clock spans the dated flows; a role's time is its transactions' first flow, so it falls inside.
  const flowReplay = useMemo(() => createReplay(data?.flowEvents ?? []), [data]);
  const domain = flowReplay.domain;
  const census = useMemo(() => {
    const counts: Record<OperationLayer, number> = { funds: 0, payer: 0, signer: 0, cosigner: 0 };
    for (const edge of data?.edges ?? []) counts[edge.layer]++;
    return counts;
  }, [data]);

  // Layout: every wallet and link takes part, whatever the clock or the layers show, so neither
  // moves anything. Only wallets without a position are placed.
  const ownLayout = useMemo(() => (givenLayout ? null : createLayoutClient()), [givenLayout]);
  useEffect(() => () => ownLayout?.dispose(), [ownLayout]);
  const layout = givenLayout ?? ownLayout;
  const layoutInput = useMemo(
    () =>
      data && {
        nodes: data.wallets.map((wallet) => wallet.id),
        edges: data.edges.map((edge) => [edge.from, edge.to] as const),
      },
    [data],
  );
  const [placing, setPlacing] = useState(false);
  const [layoutError, setLayoutError] = useState<string | null>(null);
  useEffect(() => {
    if (!layoutInput || !layout) return;
    const kept = stateRef.current.positions;
    if (!layoutInput.nodes.some((id) => !kept[id])) return;
    let current = true;
    setPlacing(true);
    layout
      .place(layoutInput, kept)
      .then((placed) => {
        if (!current) return;
        setLayoutError(null);
        setState((previous) => ({ ...previous, positions: { ...previous.positions, ...placed } }));
      })
      .catch((reason: unknown) => {
        if (current) setLayoutError(reason instanceof Error ? reason.message : String(reason));
      })
      .finally(() => {
        if (current) setPlacing(false);
      });
    return () => {
      current = false;
    };
  }, [layoutInput, layout, setState]);

  const relayout = () => {
    if (!layoutInput || !layout) return;
    setPlacing(true);
    void layout
      .relayout(layoutInput, stateRef.current.positions)
      .then(({ positions }) =>
        setState((previous) => ({
          ...previous,
          positions: { ...previous.positions, ...positions },
        })),
      )
      .catch((reason: unknown) =>
        setLayoutError(reason instanceof Error ? reason.message : String(reason)),
      )
      .finally(() => setPlacing(false));
  };

  // The drawn graph: one graphology instance, updated in place so sigma never starts over.
  const graph = useMemo(() => new Graph<NodeAttributes, EdgeAttributes>({ multi: true }), []);
  const walletsById = useMemo(
    () => new Map((data?.wallets ?? []).map((wallet) => [wallet.id, wallet])),
    [data],
  );
  const drawable = useMemo(() => {
    if (!data) return null;
    const placed = data.wallets.filter((wallet) => state.positions[wallet.id]);
    const ids = new Set(placed.map((wallet) => wallet.id));
    const edges = data.edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to));
    const degree = new Map<string, number>();
    for (const edge of edges) {
      degree.set(edge.from, (degree.get(edge.from) ?? 0) + 1);
      degree.set(edge.to, (degree.get(edge.to) ?? 0) + 1);
    }
    return { wallets: placed, edges, degree };
  }, [data, state.positions]);

  const [fontReady, setFontReady] = useState(false);
  useEffect(() => {
    let live = true;
    const fonts = typeof document === "undefined" ? undefined : document.fonts;
    if (!fonts?.load) {
      setFontReady(true);
      return;
    }
    fonts
      .load(`${skin.label.size}px ${skin.label.font}`)
      .catch(() => [])
      .then(() => {
        if (live) setFontReady(true);
      });
    return () => {
      live = false;
    };
  }, [skin.label.font, skin.label.size]);

  const container = useRef<HTMLDivElement>(null);
  const renderer = useRef<Sigma | null>(null);
  const [rendererReady, setRendererReady] = useState(false);

  useEffect(() => {
    if (!drawable) {
      graph.clear();
      return;
    }
    const keep = new Set(drawable.wallets.map((wallet) => wallet.id));
    graph.forEachNode((id) => {
      if (!keep.has(id)) graph.dropNode(id);
    });
    for (const wallet of drawable.wallets) {
      const point = state.positions[wallet.id] as { x: number; y: number };
      const attributes = {
        id: wallet.id,
        x: point.x,
        y: point.y,
        label: wallet.label,
        degree: drawable.degree.get(wallet.id) ?? 0,
        first: wallet.first,
      };
      if (graph.hasNode(wallet.id)) graph.replaceNodeAttributes(wallet.id, attributes);
      else graph.addNode(wallet.id, attributes);
    }
    const edgeIds = new Set(drawable.edges.map((edge) => edge.id));
    graph.forEachEdge((id) => {
      if (!edgeIds.has(id)) graph.dropEdge(id);
    });
    for (const edge of drawable.edges) {
      if (graph.hasEdge(edge.id)) graph.replaceEdgeAttributes(edge.id, edge);
      else graph.addEdgeWithKey(edge.id, edge.from, edge.to, edge);
    }
    // sigma starts once there is something to frame, so its first fit holds every wallet, and
    // once the label font has loaded, since sigma rasterises labels when it first draws them.
    if (!renderer.current && container.current && graph.order > 0 && fontReady) {
      const options = {
        primitives,
        styles: stylesFor(lookRef.current),
        settings: {
          autoRescale: "once",
          renderEdgeLabels: false,
          labelRenderedSizeThreshold: 6,
          labelDensity: 0.6,
          stagePadding: 32,
          minCameraRatio: 0.02,
          maxCameraRatio: 8,
          gestureTarget: "graph",
          // Under reduced motion the wheel, a double click and a drag's glide move at once.
          ...(prefersReducedMotion() && {
            zoomDuration: 0,
            inertiaDuration: 0,
            doubleClickZoomingDuration: 0,
          }),
        },
      };
      renderer.current = new Sigma(graph as never, container.current, options as never);
      setRendererReady(true);
    }
  }, [drawable, graph, state.positions, fontReady]);

  useEffect(
    () => () => {
      renderer.current?.kill();
      renderer.current = null;
    },
    [],
  );

  // The clock is the store's, shared with the timeline (BW-06-20); null is the end of the case.
  const [playing, setPlaying] = useState(false);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const reduced = useMemo(prefersReducedMotion, []);
  const cursor = useSelection((s) => s.cursor, store);
  const at = Math.min(domain?.[1] ?? 0, Math.max(domain?.[0] ?? 0, cursor ?? domain?.[1] ?? 0));

  // Comets: each flow the cursor crosses going forward sends one along its link.
  const overlay = useRef<HTMLCanvasElement>(null);
  const sparks = useRef<Spark[]>([]);
  const sparkFrame = useRef(0);
  const drawSparks = useCallback(() => {
    sparkFrame.current = 0;
    const canvas = overlay.current;
    const sigma = renderer.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !sigma || !context) {
      sparks.current = [];
      return;
    }
    const ratio = window.devicePixelRatio || 1;
    const { width, height } = sigma.getDimensions();
    if (
      canvas.width !== Math.round(width * ratio) ||
      canvas.height !== Math.round(height * ratio)
    ) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    const now = performance.now();
    context.fillStyle = lookRef.current.skin.edge.active;
    const point = (id: string) => {
      const attributes = graph.hasNode(id) ? graph.getNodeAttributes(id) : null;
      return attributes ? sigma.graphToViewport({ x: attributes.x, y: attributes.y }) : null;
    };
    sparks.current = sparks.current.filter((spark) => {
      const life = spark.flame ? SPARK_MS : QUIET_MS;
      const age = Math.max(0, now - spark.start);
      if (age > life) return false;
      const a = point(spark.from);
      const b = point(spark.to);
      if (!a || !b) return false;
      const progress = age / life;
      const s = spark.flame ? 1 - (1 - progress) ** 2 : progress * progress * (3 - 2 * progress);
      // A comet is five dots, each smaller and fainter; at this speed the eye reads a streak.
      const tail = spark.flame ? 5 : 1;
      for (let dot = 0; dot < tail; dot++) {
        const t = Math.max(0, s - dot * 0.035);
        context.globalAlpha = 1 - dot * 0.18;
        context.beginPath();
        context.arc(
          a.x + (b.x - a.x) * t,
          a.y + (b.y - a.y) * t,
          spark.flame ? 2.2 - dot * 0.35 : 1.5,
          0,
          Math.PI * 2,
        );
        context.fill();
      }
      return true;
    });
    context.globalAlpha = 1;
    if (sparks.current.length > 0) sparkFrame.current = requestAnimationFrame(drawSparks);
  }, [graph]);
  useEffect(() => () => cancelAnimationFrame(sparkFrame.current), []);

  // Every forward move of the clock sends comets, whoever moved it: this map's Play or step, or a
  // click on the timeline. Playing burns; a step or a click moves one calm dot.
  useEffect(() => {
    if (!domain || !data || reduced) return;
    return store.subscribe((now, before) => {
      if (now.cursor === before.cursor) return;
      const from = before.cursor ?? domain[1];
      const to = now.cursor ?? domain[1];
      if (!(to > from) || !stateRef.current.layers.funds || !renderer.current) return;
      const start = performance.now();
      const seen = new Set<string>();
      for (const flow of flowReplay.crossed(from, to)) {
        const edge = data.edgeOfFlow.get(flow.id);
        if (!edge || seen.has(edge)) continue;
        seen.add(edge);
        sparks.current.push({ from: flow.from, to: flow.to, start, flame: playingRef.current });
        if (seen.size >= SPARKS_PER_MOVE) break;
      }
      if (seen.size > 0 && !sparkFrame.current) {
        sparkFrame.current = requestAnimationFrame(drawSparks);
      }
    });
  }, [store, domain, data, reduced, flowReplay, drawSparks]);

  const seek = useCallback(
    (target: number) => {
      if (!domain) return;
      store.getState().setCursor(Math.min(domain[1], Math.max(domain[0], target)));
    },
    [domain, store],
  );

  // Playing runs one pass of the case in REPLAY_MS, measuring each frame on one clock. It reads
  // the cursor from the store, so a move from elsewhere carries on from where it lands.
  useEffect(() => {
    if (!playing || !domain) return;
    let frame = 0;
    let last = performance.now();
    const span = domain[1] - domain[0];
    const tick = () => {
      const now = performance.now();
      const current = store.getState().cursor;
      const from = current === null ? domain[1] : Math.min(domain[1], Math.max(domain[0], current));
      const next = from + (Math.max(0, now - last) / REPLAY_MS) * span;
      last = now;
      seek(next);
      if (next >= domain[1]) {
        setPlaying(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, domain, store, seek]);

  // Under reduced motion, the links whose flows the cursor just crossed stay lit for a moment of
  // the case's time, in order, in place of comets. Keyed by its links, so the look changes only
  // when a link joins or leaves the trail.
  const trailKey = useMemo(() => {
    if (!reduced || cursor === null || !domain || !data) return "";
    const lit = new Set<string>();
    const back = (domain[1] - domain[0]) * TRAIL_SHARE;
    for (const flow of flowReplay.crossed(cursor - back, cursor)) {
      const edge = data.edgeOfFlow.get(flow.id);
      if (edge) lit.add(edge);
    }
    return [...lit].sort().join("\n");
  }, [reduced, cursor, domain, data, flowReplay]);
  const trail = useMemo(() => new Set(trailKey === "" ? [] : trailKey.split("\n")), [trailKey]);

  // Every time a wallet or link appears, in order: the clock restyles the canvas only on these.
  const reveals = useMemo(() => {
    const times = new Set<number>();
    for (const wallet of drawable?.wallets ?? [])
      if (wallet.first !== null) times.add(wallet.first);
    for (const edge of drawable?.edges ?? []) if (edge.first !== null) times.add(edge.first);
    return [...times].sort((a, b) => a - b);
  }, [drawable]);
  const step = revealStep(reveals, cursor);

  // The look: recoloured in place on every change, never rebuilt.
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const lit = useMemo(() => {
    if (!hoveredId || !drawable?.degree.has(hoveredId)) return null;
    const near = new Set([hoveredId]);
    for (const edge of drawable.edges) {
      if (!state.layers[edge.layer]) continue;
      if (edge.from === hoveredId) near.add(edge.to);
      if (edge.to === hoveredId) near.add(edge.from);
    }
    return near;
  }, [hoveredId, drawable, state.layers]);
  const look: Look = useMemo(
    () => ({
      skin,
      selected: selectedSet,
      hovered: hoveredId,
      lit,
      cursor: step,
      layers: state.layers,
      window: sharedWindow,
      trail,
    }),
    [skin, selectedSet, hoveredId, lit, step, state.layers, sharedWindow, trail],
  );
  const lookRef = useRef(look);
  lookRef.current = look;
  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun when sigma starts, to give it the current look
  useEffect(() => {
    renderer.current?.setStyles(stylesFor(look) as never);
  }, [look, rendererReady]);

  // Pointer: click selects (Shift adds, Ctrl or Cmd toggles), the empty canvas clears, hover
  // shows the tooltip and lights the wallet's neighbours in every view.
  const [tip, setTip] = useState<{ id: string; x: number; y: number } | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun when sigma starts, to listen to it
  useEffect(() => {
    const sigma = renderer.current;
    if (!sigma) return;
    const modeOf = (event: MouseEvent | TouchEvent) =>
      event.shiftKey ? "add" : event.ctrlKey || event.metaKey ? "toggle" : "replace";
    const click = ({
      node,
      event,
    }: {
      node: string;
      event: { original: MouseEvent | TouchEvent };
    }) => store.getState().select([node], modeOf(event.original));
    const clear = () => store.getState().clearSelection();
    const enter = ({ node, event }: { node: string; event: { x: number; y: number } }) => {
      store.getState().hover(node);
      setTip({ id: node, x: event.x, y: event.y });
    };
    const leave = () => {
      store.getState().hover(null);
      setTip(null);
    };
    sigma.on("clickNode", click as never);
    sigma.on("clickStage", clear);
    sigma.on("enterNode", enter as never);
    sigma.on("leaveNode", leave);
    return () => {
      sigma.off("clickNode", click as never);
      sigma.off("clickStage", clear);
      sigma.off("enterNode", enter as never);
      sigma.off("leaveNode", leave);
    };
  }, [rendererReady, store]);

  const actions = useMemo(
    () =>
      cameraActions({
        getCamera: () => (renderer.current as Sigma).getCamera(),
        getGraph: () => graph as never,
        graphToFramedGraph: (point) =>
          renderer.current ? renderer.current.graphToFramedGraph(point) : point,
      }),
    [graph],
  );
  const safeActions = useMemo(
    () => ({
      zoomIn: () => renderer.current && actions.zoomIn(),
      zoomOut: () => renderer.current && actions.zoomOut(),
      fit: () => renderer.current && actions.fit(),
      focus: (ids: readonly string[]) => renderer.current && actions.focus(ids),
    }),
    [actions],
  );

  const toggleLayer = (layer: OperationLayer) =>
    setState((previous) => ({
      ...previous,
      layers: { ...previous.layers, [layer]: !previous.layers[layer] },
    }));

  // Keyboard, as the replay's map has it: arrows move a cursor between wallets, Enter selects it,
  // 1 to 4 toggle the layers.
  const spoken = useRef<HTMLSpanElement>(null);
  const announce = (id: string) => {
    const wallet = walletsById.get(id);
    if (!wallet || !spoken.current) return;
    spoken.current.textContent = `${wallet.label}, wallet, ${plural(drawable?.degree.get(id) ?? 0, "link")}`;
  };
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (cameraKey(event.nativeEvent, safeActions, selectedIds)) {
      event.preventDefault();
      return;
    }
    const layer = operationLayers[Number(event.key) - 1];
    if (layer && !event.ctrlKey && !event.metaKey && !event.altKey && census[layer] > 0) {
      event.preventDefault();
      toggleLayer(layer);
      return;
    }
    const sigma = renderer.current;
    const current = hoveredId && graph.hasNode(hoveredId) ? hoveredId : null;
    if (event.key === "Enter" && current) {
      event.preventDefault();
      store
        .getState()
        .select(
          [current],
          event.shiftKey ? "add" : event.ctrlKey || event.metaKey ? "toggle" : "replace",
        );
      return;
    }
    if (event.key === "Escape") {
      if (selectedIds.length > 0) {
        event.preventDefault();
        store.getState().clearSelection();
      }
      return;
    }
    if (!event.key.startsWith("Arrow") || !sigma || graph.order === 0) return;
    event.preventDefault();
    const screen = (id: string) => {
      const attributes = graph.getNodeAttributes(id);
      return sigma.graphToViewport({ x: attributes.x, y: attributes.y });
    };
    const start = current ?? selectedIds.find((id) => graph.hasNode(id)) ?? null;
    let next: string | null;
    if (!start) {
      const { width, height } = sigma.getDimensions();
      next = null;
      let best = Number.POSITIVE_INFINITY;
      graph.forEachNode((id) => {
        const point = screen(id);
        const distance = Math.hypot(point.x - width / 2, point.y - height / 2);
        if (distance < best) {
          best = distance;
          next = id;
        }
      });
    } else {
      const points: [string, { x: number; y: number }][] = [];
      graph.forEachNode((id) => {
        if (id !== start) points.push([id, screen(id)]);
      });
      next = nearestInDirection(screen(start), points, event.key) ?? start;
    }
    if (next) {
      store.getState().hover(next);
      announce(next);
    }
  };

  const legend: LegendItem[] = useMemo(() => {
    if (!data) return [];
    const tiers = new Set<Tier>();
    for (const edge of data.edges) if (edge.tier) tiers.add(edge.tier);
    return [
      { label: "Wallet", token: "mapNode" as ColorToken, shape: "circle" as const },
      ...(state.layers.funds
        ? (["observed", "derived", "hypothesis"] as const)
            .filter((tier) => tiers.has(tier))
            .map((tier) => ({
              label: TIER_LINK[tier],
              token: TIER_TOKEN[tier],
              shape: "line" as const,
            }))
        : []),
      ...(["payer", "signer", "cosigner"] as const)
        .filter((layer) => state.layers[layer] && census[layer] > 0)
        .map((layer) => ({
          label: LAYER_LINK[layer],
          token: ROLE_TOKEN[layer],
          shape: "line" as const,
        })),
    ];
  }, [data, census, state.layers]);

  let status: "loading" | "error" | "empty" | "default";
  let message: ReactNode = null;
  if (error || layoutError) {
    status = "error";
    message = (
      <p className={styles.message} role="alert">
        {error
          ? `The case couldn't be read: ${error}`
          : `The map couldn't be laid out: ${layoutError}`}
      </p>
    );
  } else if (!index) {
    status = "loading";
    message = <p className={styles.message}>Loading the case…</p>;
  } else if (data && data.wallets.length === 0) {
    status = "empty";
    message = <p className={styles.message}>This case has no wallets yet.</p>;
  } else {
    status = "default";
    if (placing && (drawable?.wallets.length ?? 0) === 0) {
      message = <p className={styles.message}>Laying out…</p>;
    }
  }

  const tipWallet = tip ? walletsById.get(tip.id) : undefined;
  const walletCount = drawable?.wallets.length ?? 0;
  const linkCount = drawable?.edges.filter((edge) => state.layers[edge.layer]).length ?? 0;
  const flowsShown = cursor === null ? (data?.flowCount ?? 0) : flowReplay.shownAt(at);

  return (
    // A group, not a landmark: a layout can hold several maps, and the panel names the view.
    // biome-ignore lint/a11y/useSemanticElements: a view, not a form fieldset
    <div
      role="group"
      className={[styles.root, className].filter(Boolean).join(" ")}
      aria-label="Operation map"
      aria-busy={status === "loading" || placing}
      data-state={status}
      data-testid="operation-map"
    >
      <Toolbar label="Operation map" className={styles.toolbar ?? ""}>
        <ToolbarGroup>
          {operationLayers.map((layer, at) => (
            <button
              key={layer}
              type="button"
              className={styles.layer}
              aria-pressed={state.layers[layer]}
              aria-keyshortcuts={String(at + 1)}
              disabled={census[layer] === 0}
              title={`${LAYER_LABEL[layer]}: ${plural(census[layer], "link")} (${at + 1})`}
              onClick={() => toggleLayer(layer)}
            >
              <kbd className={styles.key}>{at + 1}</kbd>
              {LAYER_LABEL[layer]}
            </button>
          ))}
        </ToolbarGroup>
        <ToolbarGroup>
          <IconButton
            icon="refresh"
            label="Re-layout"
            loading={placing}
            disabled={!data || walletCount === 0}
            onClick={relayout}
          />
        </ToolbarGroup>
      </Toolbar>

      <div
        ref={container}
        className={styles.stage}
        data-testid="operation-stage"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the canvas is operated by keyboard, as the replay's map is
        tabIndex={0}
        role="application"
        aria-roledescription="operation map"
        aria-label={`Operation map: ${plural(walletCount, "wallet")}, ${plural(linkCount, "link")}. Arrow keys move between wallets, Enter selects one, 1 to 4 toggle the layers.`}
        hidden={status !== "default"}
        onKeyDown={onKey}
        onBlur={() => {
          if (hoveredId && !tip) store.getState().hover(null);
        }}
      >
        <canvas ref={overlay} className={styles.overlay} />
      </div>
      <VisuallyHidden>
        <span ref={spoken} aria-live="polite" />
      </VisuallyHidden>

      {message}

      {status === "default" && (
        <>
          {legend.length > 0 && <Legend items={legend} className={styles.legend ?? ""} />}
          <p className={styles.footer}>
            {plural(walletCount, "wallet")} · {plural(linkCount, "link")}
            {cursor !== null &&
              ` · ${flowsShown} of ${plural(data?.flowCount ?? 0, "flow")} by the cursor`}
          </p>
          <CameraControls
            actions={safeActions}
            selection={selectedIds}
            className={styles.camera ?? ""}
          />
          <div className={styles.dock}>
            <Scrubber
              domain={domain ?? [0, 0]}
              value={at}
              playing={playing}
              disabled={!domain || walletCount === 0}
              onChange={(next) => {
                // Playing first, so the move it starts with already burns.
                setPlaying(next.playing);
                playingRef.current = next.playing;
                seek(next.value);
              }}
            />
          </div>
        </>
      )}

      {tip && tipWallet && (
        <VizTooltip
          x={tip.x}
          y={tip.y}
          rows={[
            { label: "Wallet", value: tipWallet.label },
            { label: "Links", value: String(drawable?.degree.get(tipWallet.id) ?? 0) },
            ...(tipWallet.first !== null
              ? [{ label: "First seen", value: day(tipWallet.first) }]
              : []),
          ]}
        />
      )}
    </div>
  );
}
