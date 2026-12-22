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
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { type EdgeLayer, extremityArrow, layerDashed, pathLine, pathLoop } from "sigma/rendering";
import { createLayoutClient, type LayoutClient, type Positions } from "../../layout/layout";
import { CameraControls } from "../../parts/Camera";
import { Scrubber } from "../../parts/Scrubber";
import {
  prefersReducedMotion,
  type SigmaStyles,
  useSigmaStage,
  whenFlag,
} from "../../parts/SigmaStage";
import { VizTooltip } from "../../parts/VizTooltip";
import { createCaseClock } from "../../projections/clock";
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
  /** Behind another tab: the canvas holds its restyles until it shows (BW-06-23). */
  hidden?: boolean;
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
/** Play crosses a folded wait this many times faster, as the replay does. */
const BREAK_SPEED = 7;
/** A comet's run along one link while playing, and a quiet dot's after a step or scrub. */
const SPARK_MS = 650;
const QUIET_MS = 1100;
/** At most this many comets start on one move; a jump across the case shows a sample. */
const SPARKS_PER_MOVE = 160;
/**
 * At most this many comets in flight: a play starts up to SPARKS_PER_MOVE a frame, and drawing
 * every one of them (6,400 at once, five dots each) took the replay to 50ms a frame (BW-06-25).
 * The oldest give way to the new.
 */
const SPARKS_LIVE = 480;
/** A comet's dots, head first: how far behind the head, how big, how faint. */
const COMET_DOTS = [0, 1, 2, 3, 4].map((dot) => ({
  lag: dot * 0.035,
  radius: 2.2 - dot * 0.35,
  alpha: 1 - dot * 0.18,
}));
const QUIET_DOT = { lag: 0, radius: 1.5, alpha: 1 };
type Dot = typeof QUIET_DOT;

/**
 * One dot drawn once, in the comets' colour at `ratio` device pixels a pixel, to be stamped where
 * each comet is: the canvas batches stamps of one picture, where hundreds of arcs in a path took
 * the GPU 100ms a frame to fill (BW-06-25). Null where the page can't draw off screen.
 */
function dotSprite(dot: Dot, colour: string, ratio: number): HTMLCanvasElement | null {
  const sprite = document.createElement("canvas");
  const side = Math.ceil((dot.radius * 2 + 2) * ratio);
  sprite.width = side;
  sprite.height = side;
  const context = sprite.getContext("2d");
  if (!context) return null;
  context.fillStyle = colour;
  context.globalAlpha = dot.alpha;
  context.beginPath();
  context.arc(side / 2, side / 2, dot.radius * ratio, 0, Math.PI * 2);
  context.fill();
  return sprite;
}
/** Under reduced motion, links whose flows the cursor crossed in this share of the case stay lit. */
const TRAIL_SHARE = QUIET_MS / REPLAY_MS;

/** How quiet a wallet or link still to come is: the replay's map values. */
const FUTURE_NODE = 0.07;
const FUTURE_EDGE = 0.035;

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

type NodeAttributes = {
  id: string;
  x: number;
  y: number;
  /** As drawn: shortened past LABEL_CHARS. */
  label: string;
  size: number;
  /** Its size while selected. */
  sizeSelected: number;
  first: number | null;
};
/**
 * A link as drawn: its colour's key is its tier for funds and its role otherwise, and `reveal` the
 * place of its first flow among the clock's reveal times (-1 when none is dated).
 */
type EdgeAttributes = MapEdge & { paint: string; reveal: number };

/** A wallet's size by its links; a selected wallet is a little larger. */
const nodeSize = (degree: number) => 2 + 0.6 * Math.log2(1 + degree);
const SELECTED_GROWTH = 1.5;
const CLEAR = "rgba(0, 0, 0, 0)";

/**
 * The wallet flags the styles read (BW-06-25): `hot` the hovered wallet, `lit` it and its
 * neighbours, `quiet` everything else while one is hovered, `ahead` not reached by the clock yet.
 */
const NODE_FLAGS = ["hot", "selected", "lit", "quiet", "ahead"] as const;
const [HOT, SELECTED, LIT, QUIET, AHEAD] = [1, 2, 4, 8, 16];
/**
 * The link flags: `active` a link of the selection or the hovered wallet (or, under reduced motion,
 * just crossed by the clock), `quiet` the rest while one is hovered, `hidden` on a layer that's off
 * or outside the shared time window. Whether the clock has reached a link is the clocked layer's.
 */
const EDGE_FLAGS = ["active", "quiet", "hidden"] as const;
const [ACTIVE, EDGE_QUIET, HIDDEN] = [1, 2, 4];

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

const LAYERS = ["funds", "payer", "signer", "cosigner"] as const;
const byLayer = <T,>(value: (layer: OperationLayer) => T) =>
  Object.fromEntries(LAYERS.map((layer) => [layer, value(layer)])) as Record<OperationLayer, T>;
/** The dash of a link by its colour's key: a funds tier's own, solid for a role. */
const dashOf = (paint: string) => TIER_DASH[(paint in TIER_DASH ? paint : "observed") as Tier];

/**
 * What sigma draws with, from the skin alone: bindings to each item's attributes, and rules on
 * its flags. No value is a function, so a pan, a zoom, a hover or a clock tick redoes no item it
 * doesn't touch.
 */
function stylesFor(skin: SigmaSkin) {
  const nodes = [
    {
      x: { attribute: "x" },
      y: { attribute: "y" },
      label: { attribute: "label" },
      size: { attribute: "size" },
      color: skin.node.rest,
      opacity: 1,
      zIndex: 0,
      depth: "nodes",
      labelColor: skin.label.color,
      labelFont: skin.label.font,
      labelSize: skin.label.size,
      labelVisibility: "auto",
      backdropVisibility: "hidden",
      visibility: "visible",
    },
    whenFlag("quiet", { color: skin.edge.rest, labelVisibility: "hidden" }),
    // A wallet the replay hasn't reached is a ghost in its place, so nothing moves as time runs.
    whenFlag("ahead", { opacity: FUTURE_NODE, labelVisibility: "hidden" }),
    whenFlag("lit", { zIndex: 1, labelVisibility: "visible" }),
    whenFlag("selected", {
      color: skin.node.selected,
      size: { attribute: "sizeSelected" },
      opacity: 1,
      zIndex: 2,
      depth: "topNodes",
      labelVisibility: "visible",
    }),
    whenFlag("hot", { color: skin.node.hovered, opacity: 1, zIndex: 3, depth: "topNodes" }),
  ];
  const paint: Record<string, string> = { ...skin.tier, ...skin.role };
  // A solid line fills its gaps with its own colour; the others leave them empty.
  const gaps = (colour: (key: string) => string) =>
    Object.fromEntries(
      Object.keys(paint).map((key) => [key, dashOf(key).solid ? colour(key) : CLEAR]),
    );
  const edges = [
    {
      // Funds carry the story; roles are context, as the replay's quiet layers are.
      size: { attribute: "layer", dict: byLayer((layer) => (layer === "funds" ? 1 : 0.75)) },
      color: { attribute: "paint", dict: paint },
      opacity: { attribute: "layer", dict: byLayer((layer) => (layer === "funds" ? 0.55 : 0.35)) },
      depth: "edges",
      // Funds point the way the value went; a role is a relation, not a movement.
      head: {
        attribute: "layer",
        dict: byLayer((layer) => (layer === "funds" ? "arrow" : "none")),
      },
      dash: {
        attribute: "paint",
        dict: Object.fromEntries(Object.keys(paint).map((key) => [key, dashOf(key).dash])),
      },
      gap: {
        attribute: "paint",
        dict: Object.fromEntries(Object.keys(paint).map((key) => [key, dashOf(key).gap])),
      },
      gapColor: { attribute: "paint", dict: gaps((key) => paint[key] as string) },
      reveal: { attribute: "reveal" },
      visibility: "visible",
    },
    whenFlag("quiet", { opacity: 0.2 }),
    whenFlag("active", {
      size: 1.5,
      color: skin.edge.active,
      opacity: 1,
      depth: "topEdges",
      gapColor: { attribute: "paint", dict: gaps(() => skin.edge.active) },
    }),
    whenFlag("hidden", { visibility: "hidden" }),
  ];
  return { nodes, edges } as unknown as SigmaStyles;
}

/** The clock as the links' shader reads it: the place of the last reveal step it has reached. */
type ClockUniform = { name: "u_cursor"; type: "float"; value: number };
/** The clock at the end of the case: every link reached. */
const WHOLE_CASE = 1e9;
/** WebGL's FLOAT, spelled out: the module loads where WebGL isn't (tests, the worker build). */
const GL_FLOAT = 5126;

/**
 * The links' look as drawn by `base`, quieted to FUTURE_EDGE where the clock hasn't reached them
 * (BW-06-25). The clock is a uniform each frame reads, so a step of the replay redraws the links
 * without sending any of them to the GPU again, which on the whole desk took 50 to 100ms a step.
 */
function clockedLayer(base: EdgeLayer, clock: ClockUniform): EdgeLayer {
  return {
    name: "clocked",
    glsl: `${base.glsl}
vec4 layer_clocked(EdgeContext ctx) {
  vec4 color = layer_${base.name}(ctx);
  if (v_reveal > u_cursor) color.a = min(color.a, ${FUTURE_EDGE.toFixed(3)});
  return color;
}
`,
    uniforms: [...base.uniforms, clock],
    attributes: [
      ...base.attributes,
      { name: "a_reveal", size: 1, type: GL_FLOAT, source: "reveal" },
    ],
    ...(base.needsNodeColors !== undefined && { needsNodeColors: base.needsNodeColors }),
  };
}

function primitivesFor(clock: ClockUniform) {
  return {
    edges: {
      paths: [pathLine(), pathLoop()],
      extremities: [extremityArrow({ lengthRatio: 4, widthRatio: 3.5 })],
      variables: {
        dash: { type: "number", default: 4 },
        gap: { type: "number", default: 3 },
        gapColor: { type: "color", default: CLEAR },
        reveal: { type: "number", default: -1 },
      },
      layers: [
        clockedLayer(
          layerDashed({
            dashSize: { attribute: "dash", default: 4 },
            gapSize: { attribute: "gap", default: 3 },
            gapColor: { attribute: "gapColor" },
          }),
          clock,
        ),
      ],
    },
  } as const;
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
  hidden = false,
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
  const elastic = useMemo(
    () => createCaseClock(flowReplay.order.map((flow) => flow.time as number)) ?? undefined,
    [flowReplay],
  );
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

  // Every time a wallet or link appears, in order: the clock changes the canvas only on these.
  const reveals = useMemo(() => {
    const times = new Set<number>();
    for (const wallet of drawable?.wallets ?? [])
      if (wallet.first !== null) times.add(wallet.first);
    for (const edge of drawable?.edges ?? []) if (edge.first !== null) times.add(edge.first);
    return [...times].sort((a, b) => a - b);
  }, [drawable]);
  const revealIndex = useMemo(() => new Map(reveals.map((time, at) => [time, at])), [reveals]);

  // What sigma draws: the placed wallets and the links between them, kept in step in place.
  const scene = useMemo(
    () =>
      drawable && {
        nodes: drawable.wallets.map((wallet): NodeAttributes => {
          const point = state.positions[wallet.id] as { x: number; y: number };
          const size = nodeSize(drawable.degree.get(wallet.id) ?? 0);
          return {
            id: wallet.id,
            x: point.x,
            y: point.y,
            label: shortLabel(wallet.label),
            size,
            sizeSelected: size + SELECTED_GROWTH,
            first: wallet.first,
          };
        }),
        edges: drawable.edges.map(
          (edge): EdgeAttributes => ({
            ...edge,
            paint: edge.layer === "funds" ? (edge.tier ?? "observed") : edge.layer,
            reveal: edge.first === null ? -1 : (revealIndex.get(edge.first) ?? -1),
          }),
        ),
      },
    [drawable, state.positions, revealIndex],
  );

  // The clock is the store's, shared with the timeline (BW-06-20); null is the end of the case.
  const [playing, setPlaying] = useState(false);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const reduced = useMemo(prefersReducedMotion, []);
  const cursor = useSelection((s) => s.cursor, store);
  const at = Math.min(domain?.[1] ?? 0, Math.max(domain?.[0] ?? 0, cursor ?? domain?.[1] ?? 0));

  // Under reduced motion, the links whose flows the cursor just crossed stay lit for a moment of
  // the case's time, in order, in place of comets. Keyed by its links, so the look changes only
  // when a link joins or leaves the trail.
  const trailKey = useMemo(() => {
    if (!reduced || cursor === null || !elastic || !data) return "";
    const lit = new Set<string>();
    const back = elastic.timeAt(elastic.placeOf(cursor) - TRAIL_SHARE);
    for (const flow of flowReplay.crossed(back, cursor)) {
      const edge = data.edgeOfFlow.get(flow.id);
      if (edge) lit.add(edge);
    }
    return [...lit].sort().join("\n");
  }, [reduced, cursor, elastic, data, flowReplay]);
  const trail = useMemo(() => new Set(trailKey === "" ? [] : trailKey.split("\n")), [trailKey]);

  const step = revealStep(reveals, cursor);

  // The flags: a hover, a selection, a clock step or a layer marks only the items it changes.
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
  const nodeFlags = useMemo(
    () => ({
      names: NODE_FLAGS,
      of: ({ id, first }: NodeAttributes) =>
        (id === hoveredId ? HOT : 0) |
        (selectedSet.has(id) ? SELECTED : 0) |
        (lit ? (lit.has(id) ? LIT : QUIET) : 0) |
        (ahead(first, step) ? AHEAD : 0),
    }),
    [hoveredId, selectedSet, lit, step],
  );
  const { layers } = state;
  const edgeFlags = useMemo(
    () => ({
      names: EDGE_FLAGS,
      of: (edge: EdgeAttributes) => {
        const active =
          selectedSet.has(edge.from) ||
          selectedSet.has(edge.to) ||
          (hoveredId !== null && (edge.from === hoveredId || edge.to === hoveredId)) ||
          trail.has(edge.id);
        return (
          (active ? ACTIVE : lit ? EDGE_QUIET : 0) |
          (layers[edge.layer] && inWindow(edge, sharedWindow) ? 0 : HIDDEN)
        );
      },
    }),
    [hoveredId, selectedSet, lit, layers, sharedWindow, trail],
  );
  const sigmaStyles = useMemo(() => stylesFor(skin), [skin]);
  // The links' clock: read by their shader each frame, so a step costs a redraw and nothing more.
  const clock = useRef<ClockUniform>({ name: "u_cursor", type: "float", value: WHOLE_CASE });
  const primitives = useMemo(() => primitivesFor(clock.current), []);
  const clockAt =
    step === null
      ? WHOLE_CASE
      : step === Number.NEGATIVE_INFINITY
        ? -1
        : (revealIndex.get(step) ?? -1);

  // sigma, the pointer, the camera and the keyboard cursor: the shared stage (BW-06-21).
  const stage = useSigmaStage<NodeAttributes, EdgeAttributes>({
    scene,
    styles: sigmaStyles,
    nodeFlags,
    edgeFlags,
    primitives,
    skin,
    store,
    paused: hidden,
    describe: (id) => {
      const wallet = walletsById.get(id);
      return wallet
        ? `${wallet.label}, wallet, ${plural(drawable?.degree.get(id) ?? 0, "link")}`
        : null;
    },
  });
  const { graph, renderer, container, tip, camera, spoken } = stage;
  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun when sigma starts, to draw the clock it starts with
  useEffect(() => {
    clock.current.value = clockAt;
    if (!hidden) renderer.current?.scheduleRender();
  }, [clockAt, hidden, stage.ready, renderer]);

  // Comets: each flow the cursor crosses going forward sends one along its link.
  const overlay = useRef<HTMLCanvasElement>(null);
  const sparks = useRef<Spark[]>([]);
  const sparkFrame = useRef(0);
  const skinRef = useRef(skin);
  skinRef.current = skin;
  // The dots' pictures, drawn again only for a new colour or pixel ratio.
  const sprites = useRef<{ key: string; dots: Map<Dot, HTMLCanvasElement | null> }>({
    key: "",
    dots: new Map(),
  });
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
    context.fillStyle = skinRef.current.edge.active;
    // Each wallet's place on screen, once a frame however many comets leave or reach it.
    const placed = new Map<string, { x: number; y: number } | null>();
    const point = (id: string) => {
      let at = placed.get(id);
      if (at === undefined) {
        const attributes = graph.hasNode(id) ? graph.getNodeAttributes(id) : null;
        at = attributes ? sigma.graphToViewport({ x: attributes.x, y: attributes.y }) : null;
        placed.set(id, at);
      }
      return at;
    };
    // Where each live comet is along its link, eased: a burn slows as it lands, a quiet dot glides.
    const flying: { a: { x: number; y: number }; b: { x: number; y: number }; s: number }[] = [];
    const resting: typeof flying = [];
    sparks.current = sparks.current.filter((spark) => {
      const life = spark.flame ? SPARK_MS : QUIET_MS;
      const age = Math.max(0, now - spark.start);
      if (age > life) return false;
      const a = point(spark.from);
      const b = point(spark.to);
      if (!a || !b) return false;
      const progress = age / life;
      const s = spark.flame ? 1 - (1 - progress) ** 2 : progress * progress * (3 - 2 * progress);
      (spark.flame ? flying : resting).push({ a, b, s });
      return true;
    });
    // A comet is five dots, each smaller and fainter; at this speed the eye reads a streak. Each
    // dot is a picture drawn once and stamped, so a frame costs the same whatever its comets.
    const colour = skinRef.current.edge.active;
    const key = `${colour} ${ratio}`;
    if (sprites.current.key !== key) sprites.current = { key, dots: new Map() };
    const { dots } = sprites.current;
    const stamp = (each: typeof flying, dot: Dot) => {
      if (each.length === 0) return;
      if (!dots.has(dot)) dots.set(dot, dotSprite(dot, colour, ratio));
      const sprite = dots.get(dot);
      for (const { a, b, s } of each) {
        const t = Math.max(0, s - dot.lag);
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t;
        if (sprite) {
          const half = sprite.width / ratio / 2;
          context.drawImage(sprite, x - half, y - half, half * 2, half * 2);
        } else {
          context.globalAlpha = dot.alpha;
          context.beginPath();
          context.arc(x, y, dot.radius, 0, Math.PI * 2);
          context.fill();
        }
      }
      context.globalAlpha = 1;
    };
    for (const dot of COMET_DOTS) stamp(flying, dot);
    stamp(resting, QUIET_DOT);
    if (sparks.current.length > 0) sparkFrame.current = requestAnimationFrame(drawSparks);
  }, [graph, renderer]);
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
      if (sparks.current.length > SPARKS_LIVE)
        sparks.current.splice(0, sparks.current.length - SPARKS_LIVE);
      if (seen.size > 0 && !sparkFrame.current) {
        sparkFrame.current = requestAnimationFrame(drawSparks);
      }
    });
  }, [store, domain, data, reduced, flowReplay, drawSparks, renderer]);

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
    if (!playing || !domain || !elastic) return;
    let frame = 0;
    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      const current = store.getState().cursor;
      const from = current === null ? domain[1] : Math.min(domain[1], Math.max(domain[0], current));
      // The clock's place moves evenly, faster over a folded wait, where nothing happens.
      const place = elastic.placeOf(from);
      const folded = elastic.breaks.some((wait) => place >= wait.from && place < wait.to);
      const next = place + (Math.max(0, now - last) / REPLAY_MS) * (folded ? BREAK_SPEED : 1);
      last = now;
      seek(elastic.timeAt(next));
      if (next >= 1) {
        setPlaying(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, domain, elastic, store, seek]);

  const toggleLayer = (layer: OperationLayer) =>
    setState((previous) => ({
      ...previous,
      layers: { ...previous.layers, [layer]: !previous.layers[layer] },
    }));

  // Keyboard, as the replay's map has it: 1 to 4 toggle the layers; the stage has the camera's
  // keys, the arrows between wallets, Enter and Escape.
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const layer = operationLayers[Number(event.key) - 1];
    if (layer && !event.ctrlKey && !event.metaKey && !event.altKey && census[layer] > 0) {
      event.preventDefault();
      toggleLayer(layer);
      return;
    }
    stage.onKey(event);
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
            actions={camera}
            selection={selectedIds}
            className={styles.camera ?? ""}
          />
          <div className={styles.dock}>
            <Scrubber
              domain={domain ?? [0, 0]}
              value={at}
              playing={playing}
              clock={elastic}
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
