import {
  type CaseIndex,
  createQueryApi,
  EdgeKind,
  type NodeKind,
  NodeKind as NodeKinds,
  Tier,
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
import { pathLine, pathLoop, sdfCircle } from "sigma/rendering";
import { createLayoutClient, type LayoutClient, type Positions } from "../../layout/layout";
import { CameraControls } from "../../parts/Camera";
import {
  createPalette,
  type Palette,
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
import {
  type SelectionStore,
  selection as sessionSelection,
  useSelection,
} from "../../store/selection";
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
  wallet: "kindWallet",
  token: "kindToken",
  tx: "kindTx",
  program: "kindProgram",
  observation: "kindObservation",
  hypothesis: "kindHypothesis",
  receipt: "kindReceipt",
  claim: "kindClaim",
  unresolved: "kindUnresolved",
};
const TIER_LABEL: Record<Tier, string> = {
  observed: "Observed",
  derived: "Derived",
  hypothesis: "Hypothesis",
};
/** The legend names a tier's line as a link, so it doesn't read as the hypothesis node kind. */
const TIER_LINK: Record<Tier, string> = {
  observed: "Observed link",
  derived: "Derived link",
  hypothesis: "Hypothesis link",
};
const TIER_TOKEN: Record<Tier, ColorToken> = {
  observed: "evidenceObserved",
  derived: "evidenceDerived",
  hypothesis: "evidenceHypothesis",
};
/** 09-visualization: solid observed, dashed derived, dotted hypothesis. Lengths in CSS pixels. */
const TIER_DASH: Record<Tier, { dash: number; gap: number; solid: boolean }> = {
  observed: { dash: 4, gap: 3, solid: true },
  derived: { dash: 5, gap: 4, solid: false },
  hypothesis: { dash: 1.5, gap: 3, solid: false },
};
const edgeKindLabel = (kind: EdgeKind) =>
  kind[0]?.toUpperCase() + kind.slice(1).replaceAll("-", " ");
const groupTokenName = (colour: number) => `vizGroup${colour}` as ColorToken;

/** Labels longer than this end in an ellipsis on the canvas; the tooltip has the rest. */
const LABEL_CHARS = 28;
const shortLabel = (label: string) =>
  label.length > LABEL_CHARS ? `${label.slice(0, LABEL_CHARS - 1).trimEnd()}…` : label;

type NodeAttributes = {
  id: string;
  x: number;
  y: number;
  /** As drawn: shortened past LABEL_CHARS. */
  label: string;
  kind: NodeKind;
  /** Its colour's name in the palette: its colour group's (`g1`…) or else its kind. */
  paint: string;
  /** Its label's colour's name in the palette. */
  ink: "label";
  size: number;
  /** Its size while selected. */
  sizeSelected: number;
};
type EdgeAttributes = { id: string; tier: Tier; from: string; to: string };

/** A node's size by its links; a selected node is a little larger. */
const nodeSize = (degree: number) => 2 + 0.6 * Math.log2(1 + degree);
const SELECTED_GROWTH = 1.5;

/**
 * The node flags the styles read (BW-06-25): `hot` the hovered node, `lit` it and its neighbours,
 * `quiet` everything else while something is hovered.
 */
const NODE_FLAGS = ["hot", "selected", "lit", "quiet"] as const;
const [HOT, SELECTED, LIT, QUIET] = [1, 2, 4, 8];
/** `active` a link of the selection or the hovered node, `quiet` the rest while one is hovered. */
const EDGE_FLAGS = ["active", "quiet"] as const;
const [ACTIVE, EDGE_QUIET] = [1, 2];

const byTier = <T,>(value: (tier: Tier) => T) =>
  Object.fromEntries(Tier.options.map((tier) => [tier, value(tier)])) as Record<Tier, T>;

/** Every colour the canvas draws in, by its name in the palette. */
function coloursFor(skin: SigmaSkin): Record<string, string> {
  return {
    ...skin.kind,
    ...Object.fromEntries(skin.groups.map((colour, index) => [`g${index + 1}`, colour])),
    ...skin.tier,
    // A tier and a node kind are both called hypothesis.
    "tier-hypothesis": skin.tier.hypothesis,
    hypothesis: skin.kind.hypothesis,
    selected: skin.node.selected,
    hovered: skin.node.hovered,
    quiet: skin.edge.rest,
    active: skin.edge.active,
    label: skin.label.color,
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
) {
  const paint: Record<string, string> = Object.fromEntries(
    [...NodeKinds.options, ...Array.from({ length: groups }, (_, index) => `g${index + 1}`)].map(
      (name) => [name, code(name)],
    ),
  );
  const nodes = [
    {
      x: { attribute: "x" },
      y: { attribute: "y" },
      label: { attribute: "label" },
      size: { attribute: "size" },
      color: { attribute: "paint", dict: paint },
      zIndex: 0,
      depth: "nodes",
      labelColor: { attribute: "ink", dict: labels },
      labelFont: label.font,
      labelSize: label.size,
      labelVisibility: "auto",
      backdropVisibility: "hidden",
      visibility: "visible",
    },
    whenFlag("lit", { zIndex: 1, labelVisibility: "visible" }),
    whenFlag("quiet", { color: code("quiet"), labelVisibility: "hidden" }),
    whenFlag("selected", {
      color: code("selected"),
      size: { attribute: "sizeSelected" },
      zIndex: 2,
      depth: "topNodes",
      labelVisibility: "visible",
    }),
    whenFlag("hot", { color: code("hovered"), zIndex: 3, depth: "topNodes" }),
  ];
  const edges = [
    {
      size: 1,
      color: { attribute: "tier", dict: byTier((tier) => code(tierName(tier))) },
      // Quiet at rest, as the replay's map edges are; the selection's and the hovered node's links light up.
      opacity: 0.55,
      depth: "edges",
      dash: { attribute: "tier", dict: byTier((tier) => TIER_DASH[tier].dash) },
      gap: { attribute: "tier", dict: byTier((tier) => TIER_DASH[tier].gap) },
      // A solid tier fills its gaps with its line's colour; the others leave them empty.
      gapFill: { attribute: "tier", dict: byTier((tier) => (TIER_DASH[tier].solid ? 1 : 0)) },
      visibility: "visible",
    },
    whenFlag("quiet", { opacity: 0.2 }),
    whenFlag("active", { size: 1.5, color: code("active"), opacity: 1, depth: "topEdges" }),
  ];
  return { nodes, edges } as unknown as SigmaStyles;
}

const primitivesFor = ({ nodeLayer, nodeVariables, edgeLayer, edgeVariables }: Palette) =>
  ({
    nodes: { shapes: [sdfCircle()], variables: nodeVariables, layers: [nodeLayer] },
    edges: {
      paths: [pathLine(), pathLoop()],
      variables: edgeVariables,
      layers: [edgeLayer],
    },
  }) as unknown as SigmaPrimitives;

/** Turns a FilterPanel edit into the view's next filters and groups. */
function applyChange(
  state: GraphViewState,
  change: FilterPanelChange,
  everything: { nodeKinds: NodeKind[]; edgeKinds: EdgeKind[]; tiers: Tier[] },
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
    const tiers = new Map<Tier, number>();
    index?.graph.forEachNode((_, node) => {
      nodeKinds.set(node.kind, (nodeKinds.get(node.kind) ?? 0) + 1);
    });
    index?.graph.forEachEdge((_, edge) => {
      edgeKinds.set(edge.kind, (edgeKinds.get(edge.kind) ?? 0) + 1);
      tiers.set(edge.tier, (tiers.get(edge.tier) ?? 0) + 1);
    });
    return { nodeKinds, edgeKinds, tiers };
  }, [index]);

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
    const input = {
      nodes: projection.nodes.map((node) => node.id),
      edges: projection.edges.map((edge) => [edge.from, edge.to] as const),
    };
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
    };
  }, [projection, layout, setState]);

  const relayout = () => {
    if (!projection || !layout) return;
    const input = {
      nodes: projection.nodes.map((node) => node.id),
      edges: projection.edges.map((edge) => [edge.from, edge.to] as const),
    };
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
  // What sigma draws: the placed nodes and the links between them, kept in step in place. A node's
  // look is in its attributes; a group edit changes only the nodes it recolours.
  const scene = useMemo(
    () =>
      drawable && {
        // A filter shows part of the same global graph; the local graph is its own.
        whole: global && index ? index : undefined,
        nodes: drawable.nodes.map((node): NodeAttributes => {
          const point = state.positions[node.id] as { x: number; y: number };
          const size = nodeSize(drawable.degree.get(node.id) ?? 0);
          const group = groupColour.get(node.id);
          return {
            id: node.id,
            x: point.x,
            y: point.y,
            label: shortLabel(node.label),
            kind: node.kind,
            paint: group ? `g${group}` : node.kind,
            ink: "label",
            size,
            sizeSelected: size + SELECTED_GROWTH,
          };
        }),
        edges: drawable.edges,
      },
    [drawable, state.positions, groupColour, global, index],
  );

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
  const nodeFlags = useMemo(
    () => ({
      names: NODE_FLAGS,
      none: hoveredId === null && selectedSet.size === 0,
      of: ({ id }: NodeAttributes) =>
        (id === hoveredId ? HOT : 0) |
        (selectedSet.has(id) ? SELECTED : 0) |
        (lit ? (lit.has(id) ? LIT : QUIET) : 0),
    }),
    [hoveredId, selectedSet, lit],
  );
  const edgeFlags = useMemo(
    () => ({
      names: EDGE_FLAGS,
      none: hoveredId === null && selectedSet.size === 0,
      of: ({ from, to }: EdgeAttributes) =>
        selectedSet.has(from) || selectedSet.has(to) || from === hoveredId || to === hoveredId
          ? ACTIVE
          : lit
            ? EDGE_QUIET
            : 0,
    }),
    [hoveredId, selectedSet, lit],
  );
  // One palette for the view's life; a new skin repaints it.
  const colours = useMemo(() => coloursFor(skin), [skin]);
  const [palette] = useState(() => createPalette(colours));
  const { font, size: labelSize } = skin.label;
  const groupCount = skin.groups.length;
  const sigmaStyles = useMemo(
    () => stylesFor(palette, { font, size: labelSize }, groupCount),
    [palette, font, labelSize, groupCount],
  );
  const primitives = useMemo(() => primitivesFor(palette), [palette]);

  // sigma, the pointer, the camera and the keyboard cursor: the shared stage (BW-06-21).
  const { container, tip, camera, spoken, onKey } = useSigmaStage<NodeAttributes, EdgeAttributes>({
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
    describe: (id) => {
      const node = nodesById.get(id);
      if (!node) return null;
      const links = drawable?.degree.get(id) ?? 0;
      return `${node.label}, ${KIND_LABEL[node.kind]}, ${links} ${links === 1 ? "link" : "links"}`;
    },
  });

  const update = (change: Partial<GraphViewState>) =>
    setState((previous) => ({ ...previous, ...change }));

  const everything = {
    nodeKinds: NodeKinds.options.filter((kind) => census.nodeKinds.has(kind)),
    edgeKinds: EdgeKind.options.filter((kind) => census.edgeKinds.has(kind)),
    tiers: Tier.options.filter((tier) => census.tiers.has(tier)),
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
    return [
      ...state.groups
        .filter((group) => group.query.trim() && parseGroupQuery(group.query).ok)
        .map((group) => ({
          label: group.query,
          token: groupTokenName(group.colour),
          shape: "circle" as const,
        })),
      ...NodeKinds.options
        .filter((kind) => kinds.has(kind))
        .map((kind) => ({
          label: KIND_LABEL[kind],
          token: KIND_TOKEN[kind],
          shape: "circle" as const,
        })),
      ...Tier.options
        .filter((tier) => tiers.has(tier))
        .map((tier) => ({
          label: TIER_LINK[tier],
          token: TIER_TOKEN[tier],
          shape: "line" as const,
        })),
    ];
  }, [projection, state.groups]);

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
          {legend.length > 0 && <Legend items={legend} className={styles.legend ?? ""} />}
          <p className={styles.footer}>
            {nodeCount} {nodeCount === 1 ? "node" : "nodes"} · {edgeCount}{" "}
            {edgeCount === 1 ? "link" : "links"}
            {hidden > 0 && ` · ${hidden} hidden: no confidence or no date`}
            {projection?.truncated && " · more beyond the limit"}
          </p>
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
            { label: "Links", value: String(drawable?.degree.get(tipNode.id) ?? 0) },
            ...(tipNode.depth !== null ? [{ label: "Depth", value: String(tipNode.depth) }] : []),
          ]}
        />
      )}
    </div>
  );
}

export type { GraphViewNode };
