import {
  type CaseIndex,
  createQueryApi,
  EdgeKind,
  isReported,
  type NodeKind,
  NodeKind as NodeKinds,
  Standing,
  standingOf,
  type Tier,
} from "@burn/case-model";
import type { SigmaSkin } from "@burn/themes";
import {
  Badge,
  FilterPanel,
  type FilterPanelChange,
  IconButton,
  Legend,
  type LegendItem,
  Toolbar,
  ToolbarGroup,
  VisuallyHidden,
} from "@burn/ui";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { pathLine, sdfCircle } from "sigma/rendering";
import {
  createLayoutClient,
  type LayoutClient,
  type LayoutInput,
  type Positions,
} from "../../layout/layout";
import { CameraControls } from "../../parts/Camera";
import {
  createPalette,
  cutLoops,
  type LoopPiece,
  type Palette,
  pathLoopPiece,
  type SigmaPrimitives,
  type SigmaStyles,
  useSigmaStage,
  whenFlag,
} from "../../parts/SigmaStage";
import { VizTooltip } from "../../parts/VizTooltip";
import {
  type GraphProjection,
  type GraphViewNode,
  type LocalDepth,
  projectGlobal,
  projectLocal,
} from "../../projections/graph";
import { JOB_KEY, JOB_LABEL, type JobKind, jobsOf } from "../../projections/jobs";
import { reportedWords } from "../../projections/standing";
import {
  type SelectionStore,
  selection as sessionSelection,
  useSelection,
} from "../../store/selection";
import { backboneOf, DENSE_LINKS } from "./backbone";
import {
  activeFilterCount,
  defaultGraphFilters,
  type GraphFilters,
  setMinConfidence,
  toGraphFilter,
} from "./filters";
import styles from "./GraphView.module.css";
import {
  addGroup,
  type ColourGroup,
  colourNodes,
  moveGroup,
  parseGroupQuery,
  removeGroup,
  updateGroup,
} from "./groups";
import { briefName } from "./names";
import { useNames } from "./useNames";

/** A colour token name, as the legend and filter panel take it. */
type ColorToken = LegendItem["token"];

export type GraphMode = "global" | "local";

/** GraphView's UI state: plain data, kept by the view state store (BW-06-02) under its stateKey. */
export interface GraphViewState {
  mode: GraphMode;
  depth: LocalDepth;
  filters: GraphFilters;
  groups: readonly ColourGroup[];
  /** Laid-out positions by node id: presentation state, never written to the case. */
  positions: Positions;
  /** The filter panel is open. */
  panelOpen: boolean;
}

export const defaultGraphViewState: GraphViewState = {
  mode: "global",
  depth: 1,
  filters: defaultGraphFilters,
  groups: [],
  positions: {},
  panelOpen: false,
};

export type GraphViewProps = {
  /** The case's knowledge-graph index; null while the case loads. */
  index: CaseIndex | null;
  /** Why the case couldn't be read. Shown instead of the graph. */
  error?: string | null;
  /** Colours and label type from the active theme (BW-06-07). A new skin recolours in place. */
  skin: SigmaSkin;
  /** Controlled state, from the view state store; the view keeps its own when absent. */
  state?: GraphViewState;
  onStateChange?: (next: GraphViewState) => void;
  /** The selection every view shares; the session's store by default. */
  store?: SelectionStore;
  /** Places nodes off the main thread; a worker-backed client by default. */
  layout?: LayoutClient;
  /** Behind another tab: the canvas holds its restyles until it shows (BW-06-23). */
  hidden?: boolean;
  className?: string;
};

const KIND_LABEL: Record<NodeKind, string> = {
  note: "Note",
  wallet: "Wallet",
  token: "Token",
  tx: "Transaction",
  program: "Program",
  observation: "Observation",
  hypothesis: "Hypothesis",
  receipt: "Receipt",
  claim: "Claim",
  unresolved: "Unresolved",
};
const KIND_TOKEN: Record<NodeKind, ColorToken> = {
  note: "kindNote",
  wallet: "mapNode",
  token: "kindToken",
  tx: "mapNode",
  program: "kindProgram",
  observation: "kindObservation",
  hypothesis: "kindHypothesis",
  receipt: "kindReceipt",
  claim: "kindClaim",
  unresolved: "kindUnresolved",
};
const TIER_LABEL: Record<Standing, string> = {
  observed: "Observed",
  reported: "Reported, no signature",
  derived: "Derived",
  hypothesis: "Hypothesis",
};
/** A wallet's colour in the palette, by its job; one no rule fits keeps its kind's. */
const JOB_PAINTS = JOB_KEY.flatMap(({ kind }) => (kind === "unknown" ? [] : [`job-${kind}`]));
/** The jobs that colour the links round a wallet: green for money in, the purples where it stops. */
const LINK_JOBS: ReadonlySet<JobKind> = new Set(["money-in", "collects", "end-of-trail"]);
/** The legend names a tier's line as a link, so it doesn't read as the hypothesis node kind. */
const TIER_LINK: Record<Standing, string> = {
  observed: "Observed link",
  reported: "Reported, no signature",
  derived: "Derived link",
  hypothesis: "Hypothesis link",
};
const TIER_TOKEN: Record<Standing, ColorToken> = {
  observed: "evidenceObserved",
  // The money's own colour: only its dashes are its own.
  reported: "mapEdgeActive",
  derived: "evidenceDerived",
  hypothesis: "evidenceHypothesis",
};
/** 09-visualization: solid observed, dashed derived, dotted hypothesis. Lengths in CSS pixels. */
const TIER_DASH: Record<Standing, { dash: number; gap: number; solid: boolean }> = {
  observed: { dash: 4, gap: 3, solid: true },
  reported: { dash: 3, gap: 4, solid: false },
  derived: { dash: 5, gap: 4, solid: false },
  hypothesis: { dash: 1.5, gap: 3, solid: false },
};
const edgeKindLabel = (kind: EdgeKind) =>
  kind[0]?.toUpperCase() + kind.slice(1).replaceAll("-", " ");
const groupTokenName = (colour: number) => `vizGroup${colour}` as ColorToken;

/** Labels longer than this end in an ellipsis on the canvas; the tooltip has the rest. */
const LABEL_CHARS = 28;
/** From a name to the edge of its plate, in pixels: less than from a dot to its name. */
const PLATE_PADDING = 2;
const shortLabel = (label: string) =>
  label.length > LABEL_CHARS ? `${label.slice(0, LABEL_CHARS - 1).trimEnd()}…` : label;

type NodeAttributes = {
  id: string;
  x: number;
  y: number;
  /** As drawn: shortened past LABEL_CHARS. */
  label: string;
  /** As drawn with little room round it. */
  brief: string;
  kind: NodeKind;
  /** Its colour's name in the palette: its colour group's (`g1`…) or else its kind. */
  paint: string;
  /** Its label's colour's name in the palette. */
  ink: "label";
  /** And its plate's. */
  plate: "plate";
  size: number;
  /** A wallet or a token is drawn in full; what only tells of one, a transaction or a note, fainter. */
  weight: "full" | "faint";
  /** Its size while selected. */
  sizeSelected: number;
};
type EdgeAttributes = Partial<LoopPiece> & {
  id: string;
  tier: Standing;
  from: string;
  to: string;
  /** Its colour's name in the palette: money's, a job's, a plain link's, or a weaker tier's. */
  paint: string;
  /** Whether a dense graph draws it at rest: a link of the backbone. */
  shown: "visible" | "hidden";
  /** How strongly it is drawn at rest. */
  look: LinkLook;
};
/** An observed link of the backbone, one of it only reported, any other of either, dust, and a weaker tier's. */
type LinkLook = "home" | "reported" | "weak" | "dust" | "tier";

/**
 * A node's size by its links, so the hubs stand out from across the room; a selected node is a
 * little larger. A big graph draws them all smaller, or its dots would cover it.
 */
const nodeSize = (degree: number, order: number) =>
  (1.4 + 0.75 * Math.sqrt(degree)) * Math.min(1, Math.max(0.35, 14 / Math.sqrt(order + 1)));
const NODE_MOST = 13;
const SELECTED_GROWTH = 1.5;
/** In a graph of more nodes than this only the largest can have their names on the canvas. */
const NAMES_MOST = 2_000;
/** How strongly a transaction or a note is drawn, and a link across the backbone. */
const FAINT = 0.55;
/** How strongly a link that names no transaction is drawn, next to one that does: its gaps fade it too (ADR-031). */
const REPORTED = 0.9;
const ACROSS = 0.16;
/** And one that is dust: seen, in the plain links' neutral, and never as money (ADR-046). */
const DUST = 0.35;

/**
 * The node flags the styles read (BW-06-25): `hot` the hovered node, `lit` it and its neighbours,
 * `quiet` everything else while something is hovered; `named` one whose name there is room for, and
 * `brief` one with room for a short one only (`names.ts`).
 */
const NODE_FLAGS = ["hot", "selected", "lit", "quiet", "named", "brief"] as const;
const [HOT, SELECTED, LIT, QUIET, NAMED, BRIEF] = [1, 2, 4, 8, 16, 32];
/**
 * `active` a link of the selection or the hovered node, `quiet` the rest while one is hovered. Of a
 * busy node's links one is lit for each node it deals with, `many`, and the others between the same
 * two are `twin`s, not drawn: on top of each other they made a beam (BW-06-58). A twin is active
 * all the same, and so lifted with the rest: left behind, it broke their run (`besideTheirHub`),
 * and a drag of the busiest hub took twice the work.
 */
const EDGE_FLAGS = ["active", "quiet", "many", "twin"] as const;
const [ACTIVE, EDGE_QUIET, MANY, TWIN] = [1, 2, 4, 8];
/** More lit links than this are too many to draw each in full. */
const MANY_LIT = 40;

const byTier = <T,>(value: (tier: Standing) => T) =>
  Object.fromEntries(Standing.options.map((tier) => [tier, value(tier)])) as Record<Standing, T>;

/** Every colour the canvas draws in, by its name in the palette. */
function coloursFor(skin: SigmaSkin): Record<string, string> {
  return {
    ...skin.kind,
    ...Object.fromEntries(skin.groups.map((colour, index) => [`g${index + 1}`, colour])),
    // A wallet has its job's colour, as on the map, and paperwork stays neutral (BW-06-38).
    ...Object.fromEntries(Object.entries(skin.job).map(([job, colour]) => [`job-${job}`, colour])),
    wallet: skin.node.rest,
    tx: skin.node.rest,
    money: skin.edge.active,
    // The edge's own neutral: in the node's, thousands of links turn white (BW-06-45).
    link: skin.edge.rest,
    ...skin.tier,
    // A tier and a node kind are both called hypothesis.
    "tier-hypothesis": skin.tier.hypothesis,
    hypothesis: skin.kind.hypothesis,
    selected: skin.label.color,
    quiet: skin.edge.rest,
    label: skin.label.color,
    plate: skin.label.halo,
  };
}
const tierName = (tier: Tier) => (tier === "hypothesis" ? "tier-hypothesis" : tier);

/**
 * What sigma draws with: bindings to each item's attributes, and rules on its flags. No value is a
 * function, so a pan, a zoom or a hover redoes no item it doesn't touch; and a colour is a code the
 * palette's shaders look up, so a theme switch redoes none either (BW-06-29).
 */
function stylesFor(
  { code, labels }: Palette,
  label: Pick<SigmaSkin["label"], "font" | "size">,
  groups: number,
  /** How strong a link of the backbone is at rest. */
  rest: number,
  /** Too many links to draw at once: the backbone alone, and what is picked out. */
  dense: boolean,
) {
  const paint: Record<string, string> = Object.fromEntries(
    [
      ...NodeKinds.options,
      ...JOB_PAINTS,
      "money",
      ...Array.from({ length: groups }, (_, index) => `g${index + 1}`),
    ].map((name) => [name, code(name)]),
  );
  const lines = Object.fromEntries(
    ["money", "link", ...JOB_PAINTS, tierName("derived"), tierName("hypothesis")].map((name) => [
      name,
      code(name),
    ]),
  );
  const nodes = [
    {
      x: { attribute: "x" },
      y: { attribute: "y" },
      label: { attribute: "label" },
      size: { attribute: "size" },
      color: { attribute: "paint", dict: paint },
      opacity: { attribute: "weight", dict: { full: 1, faint: FAINT } },
      // The larger dot lies on top, so a small one beside it never takes its clicks.
      zIndex: { attribute: "size" },
      depth: "nodes",
      labelColor: { attribute: "ink", dict: labels },
      labelFont: label.font,
      labelSize: label.size,
      // Links end at a name's plate, and none runs between its letters (BW-06-54).
      labelBackgroundColor: { attribute: "plate", dict: labels },
      labelBackgroundPadding: PLATE_PADDING,
      // Only the names there is room for (BW-06-48): sigma's own choice lets long ones overlap.
      labelVisibility: "hidden",
      backdropVisibility: "hidden",
      visibility: "visible",
    },
    // No flag changes the order (`zIndex`): sigma would sort and read the whole case again.
    whenFlag("lit", { opacity: 1 }),
    whenFlag("named", { labelVisibility: "visible" }),
    whenFlag("brief", { label: { attribute: "brief" } }),
    whenFlag("quiet", { color: code("quiet") }),
    whenFlag("selected", {
      color: code("selected"),
      size: { attribute: "sizeSelected" },
      opacity: 1,
      depth: "topNodes",
    }),
    whenFlag("hot", { depth: "topNodes" }),
  ];
  const edges = [
    {
      size: 1,
      color: { attribute: "paint", dict: lines },
      // The backbone is the shape, and the links across it a hint of what else there is; the
      // selection's and the hovered node's links light up in the same colour.
      opacity: {
        attribute: "look",
        dict: { home: rest, reported: rest * REPORTED, weak: ACROSS, dust: DUST, tier: 0.6 },
      },
      depth: "edges",
      dash: { attribute: "tier", dict: byTier((tier) => TIER_DASH[tier].dash) },
      gap: { attribute: "tier", dict: byTier((tier) => TIER_DASH[tier].gap) },
      // A solid tier fills its gaps with its line's colour; the others leave them empty.
      gapFill: { attribute: "tier", dict: byTier((tier) => (TIER_DASH[tier].solid ? 1 : 0)) },
      visibility: dense ? { attribute: "shown" } : "visible",
    },
    whenFlag("quiet", { opacity: 0.06 }),
    whenFlag("active", { size: 1.5, opacity: 0.95, depth: "topEdges", visibility: "visible" }),
    whenFlag("many", { size: 1, opacity: 0.5 }),
    whenFlag("twin", { visibility: "hidden" }),
  ];
  return { nodes, edges } as unknown as SigmaStyles;
}

/** The nodes with the least busy first. */
function smallFirst<N extends { id: string }>(
  nodes: readonly N[],
  rank: ReadonlyMap<string, number>,
) {
  const placed: N[] = [];
  const rest: N[] = [];
  for (const node of nodes) {
    const at = rank.get(node.id);
    if (at === undefined) rest.push(node);
    else placed[rank.size - at] = node;
  }
  // `filter` passes over the places of what isn't here.
  return [...rest, ...placed.filter(Boolean)];
}

/**
 * The links in the order they are drawn, each beside the others of its busier end. The links of the
 * node under the pointer are lifted over the rest, and sigma draws each unbroken run of them in one
 * call: scattered, a hub's thousand links took a thousand calls a frame.
 */
function besideTheirHub<E extends { from: string; to: string }>(
  edges: readonly E[],
  rank: ReadonlyMap<string, number>,
): E[] {
  const hubs: E[][] = [];
  for (const edge of edges) {
    const hub = Math.min(rank.get(edge.from) ?? 0, rank.get(edge.to) ?? 0);
    const own = hubs[hub];
    if (own) own.push(edge);
    else hubs[hub] = [edge];
  }
  return hubs.flat();
}

/** One link for every two nodes among these: money before a plain link, and a proven one first. */
function onePerPair(
  links: readonly { id: string; from: string; to: string }[],
  looks: ReadonlyMap<string, EdgeAttributes>,
): ReadonlySet<string> {
  const best = new Map<string, { id: string; worth: number }>();
  for (const { id, from, to } of links) {
    const look = looks.get(id);
    const worth = (look?.paint === "money" ? 2 : 0) + (look?.tier === "observed" ? 1 : 0);
    const pair = from < to ? `${from} ${to}` : `${to} ${from}`;
    if (worth > (best.get(pair)?.worth ?? -1)) best.set(pair, { id, worth });
  }
  return new Set([...best.values()].map(({ id }) => id));
}

const primitivesFor = ({ nodeLayer, nodeVariables, edgeLayer, edgeVariables }: Palette) =>
  ({
    nodes: { shapes: [sdfCircle()], variables: nodeVariables, layers: [nodeLayer] },
    edges: {
      paths: [pathLine(), pathLoopPiece()],
      variables: edgeVariables,
      layers: [edgeLayer],
    },
  }) as unknown as SigmaPrimitives;

/** What the layout pulls together: the backbone, as it is drawn, with the other links leaning. */
function layoutInput(
  { nodes, edges }: GraphProjection,
  backbone: ReadonlySet<string>,
): LayoutInput {
  const ties: [string, string][] = [];
  const weak: [string, string][] = [];
  for (const { id, from, to } of edges) (backbone.has(id) ? ties : weak).push([from, to]);
  return { nodes: nodes.map((node) => node.id), edges: ties, weak };
}

/** Turns a FilterPanel edit into the view's next filters and groups. */
function applyChange(
  state: GraphViewState,
  change: FilterPanelChange,
  everything: { nodeKinds: NodeKind[]; edgeKinds: EdgeKind[]; tiers: Standing[] },
): GraphViewState {
  const list = <T extends string>(selected: string[], all: readonly T[]) =>
    all.every((value) => selected.includes(value)) ? null : (selected as T[]);
  switch (change.type) {
    case "group": {
      const key = change.id as "nodeKinds" | "edgeKinds" | "tiers";
      return {
        ...state,
        filters: { ...state.filters, [key]: list(change.selected, everything[key]) },
      };
    }
    case "slider": {
      const least = typeof change.value === "number" ? change.value : change.value[0];
      return { ...state, filters: setMinConfidence(state.filters, least > 0 ? least : null) };
    }
    case "color-group-query":
      return { ...state, groups: updateGroup(state.groups, change.index, { query: change.query }) };
    case "color-group-move":
      return {
        ...state,
        groups: moveGroup(state.groups, change.index, change.direction === "up" ? -1 : 1),
      };
    case "color-group-remove":
      return { ...state, groups: removeGroup(state.groups, change.index) };
    case "color-group-add":
      return { ...state, groups: addGroup(state.groups) };
    case "reset":
      return { ...state, filters: defaultGraphFilters, groups: [] };
  }
}

/**
 * The knowledge graph, Obsidian-style: the whole index, or the neighbourhood of the selection 1
 * to 3 rings deep, with filters, colour groups, a legend and the shared camera (09-visualization).
 * Drawn by sigma.js from the graph projection; it reads and writes the shared selection, so a
 * wallet picked here is picked in the map, the timeline and the Inspector.
 *
 * Positions are kept per view: only nodes without one are placed, and only Re-layout moves the
 * rest. Nothing recentres on a selection; Focus does that when asked.
 */
export function GraphView({
  index,
  error = null,
  skin,
  state: controlled,
  onStateChange,
  store = sessionSelection,
  layout: givenLayout,
  hidden: offscreen = false,
  className,
}: GraphViewProps) {
  const [own, setOwn] = useState(defaultGraphViewState);
  const state = controlled ?? own;
  const stateRef = useRef(state);
  stateRef.current = state;
  const setState = useCallback(
    (update: (previous: GraphViewState) => GraphViewState) => {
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

  const api = useMemo(() => (index ? createQueryApi(index) : null), [index]);
  const filter = useMemo(
    () => toGraphFilter(state.filters, sharedWindow),
    [state.filters, sharedWindow],
  );
  // The global graph doesn't depend on the selection, so selecting never re-projects it.
  const global = state.mode === "global";
  const globalProjection = useMemo(
    () => (index && !error && global ? projectGlobal(index, filter) : null),
    [index, error, global, filter],
  );
  const localProjection = useMemo(() => {
    if (!index || !api || error || global || selectedIds.length === 0) return null;
    return projectLocal(api, index, selectedIds, state.depth, filter);
  }, [index, api, error, global, state.depth, filter, selectedIds]);
  // Nothing to project while the case is loading or couldn't be read.
  const projection: GraphProjection | null = global ? globalProjection : localProjection;

  // What the case holds, for the filter panel's options and counts.
  const census = useMemo(() => {
    const nodeKinds = new Map<NodeKind, number>();
    const edgeKinds = new Map<EdgeKind, number>();
    const tiers = new Map<Standing, number>();
    index?.graph.forEachNode((_, node) => {
      nodeKinds.set(node.kind, (nodeKinds.get(node.kind) ?? 0) + 1);
    });
    index?.graph.forEachEdge((_, edge) => {
      edgeKinds.set(edge.kind, (edgeKinds.get(edge.kind) ?? 0) + 1);
      const tier = standingOf(edge);
      tiers.set(tier, (tiers.get(tier) ?? 0) + 1);
    });
    return { nodeKinds, edgeKinds, tiers };
  }, [index]);

  const backbone = useMemo(() => (index ? backboneOf(index) : new Set<string>()), [index]);
  // Layout: place what has no position, keep everything else where it is.
  const ownLayout = useMemo(() => (givenLayout ? null : createLayoutClient()), [givenLayout]);
  useEffect(() => () => ownLayout?.dispose(), [ownLayout]);
  const layout = givenLayout ?? ownLayout;
  const [placing, setPlacing] = useState(false);
  const [layoutError, setLayoutError] = useState<string | null>(null);
  useEffect(() => {
    if (!projection || !layout) return;
    const kept = stateRef.current.positions;
    const missing = projection.nodes.some((node) => !kept[node.id]);
    if (!missing) return;
    let current = true;
    setPlacing(true);
    const input = layoutInput(projection, backbone);
    layout
      .place(input, kept)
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
      setPlacing(false);
    };
  }, [projection, layout, setState, backbone]);

  const relayout = () => {
    if (!projection || !layout) return;
    const input = layoutInput(projection, backbone);
    setPlacing(true);
    void layout
      .relayout(input, stateRef.current.positions)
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

  const nodesById = useMemo(
    () => new Map((projection?.nodes ?? []).map((node) => [node.id, node])),
    [projection],
  );
  const drawable = useMemo(() => {
    if (!projection) return null;
    // Each placed node's links, counted; a link needs both its ends placed.
    const degree = new Map<string, number>();
    const nodes = projection.nodes.filter((node) => {
      const placed = state.positions[node.id] !== undefined;
      if (placed) degree.set(node.id, 0);
      return placed;
    });
    const edges = projection.edges.filter((edge) => {
      const from = degree.get(edge.from);
      const to = degree.get(edge.to);
      if (from === undefined || to === undefined) return false;
      degree.set(edge.from, from + 1);
      // A link from a node to itself counts at both ends.
      degree.set(edge.to, (edge.from === edge.to ? from + 1 : to) + 1);
      return true;
    });
    return { nodes, edges, degree };
  }, [projection, state.positions]);

  // Each node's colour group, from the groups' queries.
  const groupColour = useMemo(
    () => colourNodes(state.groups, projection?.nodes ?? []),
    [state.groups, projection],
  );
  // Each wallet's job, from every funds link of the case whatever is shown, as the map has it.
  const { jobs, moves } = useMemo(() => {
    const links: { from: string; to: string; dust: boolean }[] = [];
    const wallets: string[] = [];
    index?.graph.forEachNode((id, node) => {
      if (node.kind === "wallet") wallets.push(id);
    });
    index?.graph.forEachEdge((_, edge, from, to) => {
      if (edge.kind === "funds") links.push({ from, to, dust: edge.dust === true });
    });
    return {
      jobs: jobsOf(wallets, links),
      moves: new Set(links.flatMap(({ from, to, dust }) => (dust ? [] : [from, to]))),
    };
  }, [index]);
  // A link that isn't money has the job colour of the wallet it is about, so each part of the case
  // stands in its own light. Between two such jobs, or with none, it stays neutral.
  const linkPaint = useCallback(
    (from: string, to: string) => {
      const about = (id: string) => {
        const kind = jobs.get(id)?.kind;
        return kind && LINK_JOBS.has(kind) ? kind : null;
      };
      const [one, other] = [about(from), about(to)];
      const job = one && other && one !== other ? null : (one ?? other);
      return job ? `job-${job}` : "link";
    },
    [jobs],
  );
  // The wallet each transaction hangs from: it has that wallet's colour, so a burst is one colour.
  const homes = useMemo(() => {
    const of = new Map<string, string>();
    for (const link of backbone) {
      const [from, to] = index?.graph.extremities(link) ?? [];
      if (from === undefined || to === undefined) continue;
      for (const [node, other] of [
        [from, to],
        [to, from],
      ] as const) {
        if (index?.graph.getNodeAttribute(node, "kind") === "tx" && jobs.has(other)) {
          if (!of.has(node)) of.set(node, other);
        }
      }
    }
    return of;
  }, [index, backbone, jobs]);
  // Each node's colour by name, its job's or its kind's, and each link's look: found once for the
  // case, so a filter only picks from them.
  const paints = useMemo(() => {
    const of = new Map<string, string>();
    index?.graph.forEachNode((id, { kind }) => {
      const wallet = homes.get(id) ?? id;
      const job = jobs.get(wallet)?.kind ?? "unknown";
      // Money that comes and goes with no single job is still money (BW-06-46).
      of.set(id, job !== "unknown" ? `job-${job}` : moves.has(wallet) ? "money" : kind);
    });
    return of;
  }, [index, jobs, moves, homes]);
  const looks = useMemo(() => {
    const of = new Map<string, EdgeAttributes>();
    index?.graph.forEachEdge((id, edge, from, to) => {
      const { kind, tier } = edge;
      const home = backbone.has(id);
      const observed = tier === "observed";
      const reported = isReported(edge);
      const dust = kind === "funds" && edge.dust === true;
      const observedLook = dust ? "dust" : !home ? "weak" : reported ? "reported" : "home";
      of.set(id, {
        id,
        tier: reported ? "reported" : tier,
        from,
        to,
        shown: home ? "visible" : "hidden",
        look: observed ? observedLook : "tier",
        paint: !observed
          ? tierName(tier)
          : dust
            ? "link"
            : kind === "funds"
              ? "money"
              : linkPaint(from, to),
      });
    });
    return of;
  }, [index, backbone, linkPaint]);
  // Every node's place in the whole case, the busiest first: found once, so a filter sorts nothing.
  const rank = useMemo(() => {
    if (!index) return new Map<string, number>();
    const { graph } = index;
    const degree = new Map(graph.mapNodes((id) => [id, graph.degree(id)] as const));
    const ids = [...degree].sort((a, b) => b[1] - a[1]);
    return new Map(ids.map(([id], at) => [id, at]));
  }, [index]);
  // The order counts once: sigma keeps what it has of a case, so a filter needn't sort again.
  const ordered = useRef<CaseIndex | null>(null);
  // What sigma draws: the placed nodes and the links between them, kept in step in place. A node's
  // look is in its attributes; a group edit changes only the nodes it recolours.
  const scene = useMemo(
    () =>
      drawable && {
        // A filter shows part of the same global graph; the local graph is its own.
        whole: global && index ? index : undefined,
        // In about the order they are drawn, the small under the large: sigma sorts them again at
        // each move of a node, and what is in order already costs it little.
        nodes: (ordered.current === index ? drawable.nodes : smallFirst(drawable.nodes, rank)).map(
          (node): NodeAttributes => {
            const point = state.positions[node.id] as { x: number; y: number };
            const group = groupColour.get(node.id);
            const size = Math.min(
              NODE_MOST,
              nodeSize(drawable.degree.get(node.id) ?? 0, drawable.nodes.length),
            );
            // sigma measures every name again at each move, seen or not: in a large case only the
            // busiest have one on the canvas.
            const label =
              global && (rank.get(node.id) ?? 0) >= NAMES_MOST ? "" : shortLabel(node.label);
            return {
              id: node.id,
              x: point.x,
              y: point.y,
              label,
              brief: briefName(label),
              kind: node.kind,
              paint: group ? `g${group}` : (paints.get(node.id) ?? node.kind),
              ink: "label",
              plate: "plate",
              weight: node.kind === "wallet" || node.kind === "token" ? "full" : "faint",
              size,
              sizeSelected: size + SELECTED_GROWTH,
            };
          },
        ),
        edges: cutLoops(
          (ordered.current === index
            ? drawable.edges
            : besideTheirHub(drawable.edges, rank)
          ).flatMap(({ id }) => looks.get(id) ?? []),
        ),
      },
    [drawable, state.positions, groupColour, paints, looks, global, index, rank],
  );

  const shown = useMemo(() => {
    const degree = drawable?.degree;
    return degree ? (id: string) => degree.has(id) : null;
  }, [drawable]);

  // The flags: a hover or a selection marks only the items whose flags it changes.
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const lit = useMemo(() => {
    if (!hoveredId || !drawable?.degree.has(hoveredId)) return null;
    const near = new Set([hoveredId]);
    for (const edge of drawable.edges) {
      if (edge.from === hoveredId) near.add(edge.to);
      if (edge.to === hoveredId) near.add(edge.from);
    }
    return near;
  }, [hoveredId, drawable]);
  const { names, onDraw } = useNames({
    order: rank,
    shown,
    hoveredId: lit ? hoveredId : null,
    selected: selectedSet,
    lit,
    places: scene,
    size: skin.label.size,
  });
  const nodeFlags = useMemo(
    () => ({
      names: NODE_FLAGS,
      none: hoveredId === null && selectedSet.size === 0 && names.size === 0,
      of: ({ id }: NodeAttributes) =>
        (id === hoveredId ? HOT : 0) |
        (selectedSet.has(id) ? SELECTED : 0) |
        (lit ? (lit.has(id) ? LIT : QUIET) : 0) |
        (names.has(id) ? NAMED : 0) |
        (names.get(id) === "brief" ? BRIEF : 0),
    }),
    [hoveredId, selectedSet, lit, names],
  );
  const edgeFlags = useMemo(() => {
    const none = hoveredId === null && selectedSet.size === 0;
    const picked = ({ from, to }: { from: string; to: string }) =>
      selectedSet.has(from) || selectedSet.has(to) || from === hoveredId || to === hoveredId;
    const links = none ? [] : (drawable?.edges ?? []).filter(picked);
    const many = links.length > MANY_LIT ? onePerPair(links, looks) : null;
    return {
      names: EDGE_FLAGS,
      none,
      of: (edge: EdgeAttributes) => {
        if (!picked(edge)) return lit ? EDGE_QUIET : 0;
        if (!many) return ACTIVE;
        return edge.from === edge.to || many.has(edge.id) ? ACTIVE | MANY : ACTIVE | TWIN;
      },
    };
  }, [hoveredId, selectedSet, lit, drawable, looks]);
  // One palette for the view's life; a new skin repaints it.
  const colours = useMemo(() => coloursFor(skin), [skin]);
  const [palette] = useState(() => createPalette(colours));
  const { font, size: labelSize } = skin.label;
  const groupCount = skin.groups.length;
  // The more links, the fainter each: in steps, so a filter rarely restyles them all.
  const links = projection?.edges.length ?? 0;
  const dense = links > DENSE_LINKS;
  const rest = links > 400 ? 0.45 : 0.6;
  const sigmaStyles = useMemo(
    () => stylesFor(palette, { font, size: labelSize }, groupCount, rest, dense),
    [palette, font, labelSize, groupCount, rest, dense],
  );
  const primitives = useMemo(() => primitivesFor(palette), [palette]);

  // sigma, the pointer, the camera and the keyboard cursor: the shared stage (BW-06-21).
  const { container, ready, tip, camera, spoken, onKey } = useSigmaStage<
    NodeAttributes,
    EdgeAttributes
  >({
    scene,
    styles: sigmaStyles,
    palette,
    colours,
    nodeFlags,
    edgeFlags,
    primitives,
    skin,
    store,
    paused: offscreen,
    onDraw,
    // A dense graph draws its backbone alone, and what isn't seen shouldn't pull.
    pulls: ({ shown }) => (shown === "visible" ? "home" : dense ? null : "lean"),
    onMove: (places) =>
      setState((previous) => ({ ...previous, positions: { ...previous.positions, ...places } })),
    describe: (id) => {
      const node = nodesById.get(id);
      if (!node) return null;
      const links = drawable?.degree.get(id) ?? 0;
      return `${node.label}, ${KIND_LABEL[node.kind]}, ${links} ${links === 1 ? "link" : "links"}`;
    },
  });
  // Only once sigma has the case: a scene made while it starts would hand it over unsorted.
  useEffect(() => {
    ordered.current = ready && scene && global ? index : null;
  }, [ready, scene, global, index]);

  const update = (change: Partial<GraphViewState>) =>
    setState((previous) => ({ ...previous, ...change }));

  const everything = {
    nodeKinds: NodeKinds.options.filter((kind) => census.nodeKinds.has(kind)),
    edgeKinds: EdgeKind.options.filter((kind) => census.edgeKinds.has(kind)),
    tiers: Standing.options.filter((tier) => census.tiers.has(tier)),
  };
  const panel = state.panelOpen && index && (
    <FilterPanel
      className={styles.panel ?? ""}
      groups={[
        {
          id: "nodeKinds",
          title: "Node kinds",
          options: everything.nodeKinds.map((kind) => ({
            value: kind,
            label: KIND_LABEL[kind],
            count: census.nodeKinds.get(kind) ?? 0,
            token: KIND_TOKEN[kind],
          })),
          selected: state.filters.nodeKinds ?? everything.nodeKinds,
        },
        {
          id: "edgeKinds",
          title: "Link kinds",
          options: everything.edgeKinds.map((kind) => ({
            value: kind,
            label: edgeKindLabel(kind),
            count: census.edgeKinds.get(kind) ?? 0,
          })),
          selected: state.filters.edgeKinds ?? everything.edgeKinds,
        },
        {
          id: "tiers",
          title: "Tiers",
          options: everything.tiers.map((tier) => ({
            value: tier,
            label: TIER_LABEL[tier],
            count: census.tiers.get(tier) ?? 0,
            token: TIER_TOKEN[tier],
          })),
          selected: state.filters.tiers ?? everything.tiers,
        },
      ]}
      sliders={[
        {
          id: "minConfidence",
          label: "Minimum confidence",
          value: typeof state.filters.minConfidence === "number" ? state.filters.minConfidence : 0,
          min: 0,
          max: 1,
          step: 0.05,
          format: (value) => value.toFixed(2),
        },
      ]}
      colorGroups={state.groups.map((group) => {
        const parsed = parseGroupQuery(group.query);
        return {
          query: group.query,
          token: groupTokenName(group.colour),
          ...(!parsed.ok && { error: parsed.error }),
        };
      })}
      onChange={(change) => setState((previous) => applyChange(previous, change, everything))}
    />
  );

  const legend: LegendItem[] = useMemo(() => {
    if (!projection) return [];
    const kinds = new Set(projection.nodes.map((node) => node.kind));
    const tiers = new Set(projection.edges.map((edge) => edge.tier));
    const wallets = projection.nodes.filter((node) => node.kind === "wallet");
    const done = new Set(wallets.flatMap(({ id }) => jobs.get(id)?.kind ?? []));
    const mixed = wallets.some(({ id }) => jobs.get(id)?.kind === "unknown" && moves.has(id));
    const idle = wallets.some(({ id }) => !moves.has(id));
    return [
      ...state.groups
        .filter((group) => group.query.trim() && parseGroupQuery(group.query).ok)
        .map((group) => ({
          label: group.query,
          token: groupTokenName(group.colour),
          shape: "circle" as const,
        })),
      ...JOB_KEY.filter(({ kind }) => (kind === "unknown" ? idle : done.has(kind))).map(
        ({ kind, token }) => ({ label: JOB_LABEL[kind], token, shape: "circle" as const }),
      ),
      ...(mixed
        ? [{ label: "Money both ways", token: "mapEdgeActive" as const, shape: "circle" as const }]
        : []),
      ...NodeKinds.options
        // Wallets are named by their jobs, just above.
        .filter((kind) => kind !== "wallet" && kinds.has(kind))
        .map((kind) => ({
          label: kind === "tx" ? "Transaction, in its wallet's colour" : KIND_LABEL[kind],
          token: KIND_TOKEN[kind],
          shape: "circle" as const,
        })),
      ...(projection.edges.some((edge) => edge.kind === "funds" && !edge.dust)
        ? [{ label: "Money", token: "mapEdgeActive" as const, shape: "line" as const }]
        : []),
      ...(projection.edges.some(({ dust }) => dust)
        ? [{ label: "Dust, not money", token: "mapEdge" as const, shape: "line" as const }]
        : []),
      ...Standing.options
        // Money and plain links are observed, so only the weaker tiers need a line of their own.
        .filter((tier) => tier !== "observed" && tiers.has(tier))
        .map((tier) => ({
          label: TIER_LINK[tier],
          token: TIER_TOKEN[tier],
          shape: tier === "reported" ? ("dashes" as const) : ("line" as const),
        })),
    ];
  }, [projection, state.groups, jobs, moves]);

  const [keyOpen, setKeyOpen] = useState(false);
  const hidden = projection ? projection.hidden.confidence + projection.hidden.undated : 0;
  const filters = activeFilterCount(state.filters);

  let status: "loading" | "error" | "empty" | "default";
  let message: ReactNode = null;
  if (error || layoutError) {
    status = "error";
    message = (
      <p className={styles.message} role="alert">
        {error
          ? `The case couldn't be read: ${error}`
          : `The graph couldn't be laid out: ${layoutError}`}
      </p>
    );
  } else if (!index) {
    status = "loading";
    message = <p className={styles.message}>Loading the case…</p>;
  } else if (state.mode === "local" && selectedIds.length === 0) {
    status = "empty";
    message = (
      <div className={styles.message}>
        <p>Select a node to see its neighbourhood.</p>
        <button type="button" className={styles.link} onClick={() => update({ mode: "global" })}>
          Show the whole graph
        </button>
      </div>
    );
  } else if (projection && projection.nodes.length === 0) {
    status = "empty";
    message = (
      <div className={styles.message}>
        <p>{filters > 0 ? "No node matches the filters." : "This case has no nodes yet."}</p>
        {filters > 0 && (
          <button
            type="button"
            className={styles.link}
            onClick={() => update({ filters: defaultGraphFilters })}
          >
            Clear the filters
          </button>
        )}
      </div>
    );
  } else {
    status = "default";
    if (placing && (drawable?.nodes.length ?? 0) === 0) {
      message = <p className={styles.message}>Laying out…</p>;
    }
  }

  const tipNode = tip ? nodesById.get(tip.id) : undefined;
  const nodeCount = drawable?.nodes.length ?? 0;
  const edgeCount = drawable?.edges.length ?? 0;
  const reported = useMemo(
    () =>
      drawable?.edges.filter(({ kind, tier }) => kind === "funds" && tier === "reported").length ??
      0,
    [drawable],
  );
  const gaps = [
    ...(reported > 0 ? [reportedWords(reported)] : []),
    ...(dense ? ["key links, hover for all"] : []),
    ...(hidden > 0 ? [`${hidden} hidden: no confidence or no date`] : []),
    ...(projection?.truncated ? ["more beyond the limit"] : []),
  ];

  return (
    // A group, not a landmark: a layout can hold several graphs, and the panel names the view.
    // biome-ignore lint/a11y/useSemanticElements: a view, not a form fieldset
    <div
      role="group"
      className={[styles.root, className].filter(Boolean).join(" ")}
      aria-label="Graph"
      aria-busy={status === "loading" || placing}
      data-state={status}
      data-testid="graph-view"
    >
      <Toolbar label="Graph" className={styles.toolbar ?? ""}>
        <ToolbarGroup>
          {(["global", "local"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className={styles.toggle}
              aria-pressed={state.mode === mode}
              onClick={() => update({ mode })}
            >
              {mode === "global" ? "Global" : "Local"}
            </button>
          ))}
        </ToolbarGroup>
        {state.mode === "local" && (
          <ToolbarGroup>
            {([1, 2, 3] as const).map((depth) => (
              <button
                key={depth}
                type="button"
                className={styles.toggle}
                aria-pressed={state.depth === depth}
                aria-label={`Depth ${depth}`}
                onClick={() => update({ depth })}
              >
                {depth}
              </button>
            ))}
          </ToolbarGroup>
        )}
        <ToolbarGroup>
          <span className={styles.filter}>
            <IconButton
              icon="filter"
              label={filters > 0 ? `Filters (${filters} on)` : "Filters"}
              pressed={state.panelOpen}
              onClick={() => update({ panelOpen: !state.panelOpen })}
            />
            {filters > 0 && (
              <Badge tone="accent" className={styles.count ?? ""}>
                {filters}
              </Badge>
            )}
          </span>
          <IconButton
            icon="info"
            label="Key and counts"
            pressed={keyOpen}
            disabled={status !== "default"}
            onClick={() => {
              setKeyOpen(!keyOpen);
              if (!keyOpen) update({ panelOpen: false });
            }}
          />
          <IconButton
            icon="refresh"
            label="Re-layout"
            loading={placing}
            disabled={!projection || nodeCount === 0}
            onClick={relayout}
          />
        </ToolbarGroup>
      </Toolbar>

      <div
        ref={container}
        className={styles.stage}
        data-testid="graph-stage"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the canvas is operated by keyboard, as the replay's map is
        tabIndex={0}
        role="application"
        aria-roledescription="graph"
        aria-label={`Knowledge graph: ${nodeCount} ${nodeCount === 1 ? "node" : "nodes"}, ${edgeCount} ${edgeCount === 1 ? "link" : "links"}. Arrow keys move between nodes, Enter selects one.`}
        hidden={status !== "default"}
        onKeyDown={onKey}
        onBlur={() => {
          if (hoveredId && !tip) store.getState().hover(null);
        }}
      />
      <VisuallyHidden>
        <span ref={spoken} aria-live="polite" />
      </VisuallyHidden>

      {message}

      {status === "default" && (
        <>
          {keyOpen && !state.panelOpen && (
            <div className={styles.about} data-testid="graph-about">
              <p className={styles.counts}>
                {nodeCount} {nodeCount === 1 ? "node" : "nodes"} · {edgeCount}{" "}
                {edgeCount === 1 ? "link" : "links"}
              </p>
              {legend.length > 0 && <Legend items={legend} className={styles.legend ?? ""} />}
            </div>
          )}
          {/* Only what the drawing alone would hide: the rest waits in the key (BW-06-53). */}
          {gaps.length > 0 && (
            <p className={styles.gaps} data-testid="graph-gaps">
              {gaps.join(" · ")}
            </p>
          )}
          <CameraControls actions={camera} selection={selectedIds} />
        </>
      )}

      {panel}

      {tip && tipNode && (
        <VizTooltip
          x={tip.x}
          y={tip.y}
          rows={[
            { label: KIND_LABEL[tipNode.kind], value: tipNode.label },
            ...(tipNode.part ? [{ label: "In the case", value: tipNode.part }] : []),
            { label: "Links", value: String(drawable?.degree.get(tipNode.id) ?? 0) },
            ...(tipNode.depth !== null ? [{ label: "Depth", value: String(tipNode.depth) }] : []),
          ]}
        />
      )}
    </div>
  );
}

export type { GraphViewNode };
