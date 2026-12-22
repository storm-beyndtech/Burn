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
import { layerDashed, pathLine, pathLoop } from "sigma/rendering";
import { createLayoutClient, type LayoutClient, type Positions } from "../../layout/layout";
import { CameraControls, cameraActions, cameraKey } from "../../parts/Camera";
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

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

/** Labels longer than this end in an ellipsis on the canvas; the tooltip has the rest. */
const LABEL_CHARS = 28;
const shortLabel = (label: string) =>
  label.length > LABEL_CHARS ? `${label.slice(0, LABEL_CHARS - 1).trimEnd()}…` : label;

/** The look the canvas draws with: rebuilt when the skin, selection, hover or groups change. */
interface Look {
  skin: SigmaSkin;
  selected: ReadonlySet<string>;
  hovered: string | null;
  /** The hovered node and its neighbours; everything else is quiet while something is hovered. */
  lit: ReadonlySet<string> | null;
  groupColour: ReadonlyMap<string, number>;
}

type NodeAttributes = {
  id: string;
  x: number;
  y: number;
  label: string;
  kind: NodeKind;
  degree: number;
};
type EdgeAttributes = { tier: Tier; from: string; to: string };

function nodeStyles(look: Look) {
  const { skin, selected, hovered, lit, groupColour } = look;
  const colourOf = (id: string, kind: NodeKind) => {
    if (id === hovered) return skin.node.hovered;
    if (selected.has(id)) return skin.node.selected;
    if (lit && !lit.has(id)) return skin.edge.rest;
    const group = groupColour.get(id);
    return (group && skin.groups[group - 1]) || skin.kind[kind];
  };
  const id = (attributes: NodeAttributes) => attributes.id;
  return {
    x: { attribute: "x" },
    y: { attribute: "y" },
    label: (attributes: NodeAttributes) => shortLabel(attributes.label),
    size: (attributes: NodeAttributes) =>
      2 + 0.6 * Math.log2(1 + attributes.degree) + (selected.has(id(attributes)) ? 1.5 : 0),
    color: (attributes: NodeAttributes) => colourOf(id(attributes), attributes.kind),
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
        : lit
          ? "hidden"
          : "auto",
    backdropVisibility: "hidden",
    visibility: "visible",
  } as const;
}

function edgeStyles(look: Look) {
  const { skin, selected, lit, hovered } = look;
  const touches = (attributes: EdgeAttributes, set: ReadonlySet<string>) =>
    set.has(attributes.from) || set.has(attributes.to);
  const hoveredEdge = (attributes: EdgeAttributes) =>
    hovered !== null && (attributes.from === hovered || attributes.to === hovered);
  const colour = (attributes: EdgeAttributes) =>
    touches(attributes, selected) || hoveredEdge(attributes)
      ? skin.edge.active
      : skin.tier[attributes.tier];
  return {
    size: (attributes: EdgeAttributes) =>
      touches(attributes, selected) || hoveredEdge(attributes) ? 1.5 : 1,
    color: colour,
    // Quiet at rest, as the replay's map edges are; the selection's and the hovered node's links light up.
    opacity: (attributes: EdgeAttributes) =>
      touches(attributes, selected) || hoveredEdge(attributes) ? 1 : lit ? 0.2 : 0.55,
    depth: (attributes: EdgeAttributes) =>
      touches(attributes, selected) || hoveredEdge(attributes) ? "topEdges" : "edges",
    dash: (attributes: EdgeAttributes) => TIER_DASH[attributes.tier].dash,
    gap: (attributes: EdgeAttributes) => TIER_DASH[attributes.tier].gap,
    // A solid tier fills its gaps with its own colour; the others leave them empty.
    gapColor: (attributes: EdgeAttributes) =>
      TIER_DASH[attributes.tier].solid ? colour(attributes) : "rgba(0, 0, 0, 0)",
    visibility: "visible",
  } as const;
}

const primitives = {
  edges: {
    paths: [pathLine(), pathLoop()],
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

/** The node nearest the cursor's screen point in an arrow key's direction, or null. */
function nearestInDirection(
  from: { x: number; y: number },
  points: Iterable<[string, { x: number; y: number }]>,
  key: string,
): string | null {
  const direction = {
    ArrowRight: [1, 0],
    ArrowLeft: [-1, 0],
    ArrowDown: [0, 1],
    ArrowUp: [0, -1],
  }[key];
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
  const projection: GraphProjection | null = useMemo(() => {
    // Nothing to project while the case is loading or couldn't be read.
    if (!index || !api || error) return null;
    if (state.mode === "global") return projectGlobal(index, filter);
    if (selectedIds.length === 0) return null;
    return projectLocal(api, index, selectedIds, state.depth, filter);
  }, [index, api, error, state.mode, state.depth, filter, selectedIds]);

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

  // The drawn graph: one graphology instance, updated in place so sigma never starts over.
  const graph = useMemo(() => new Graph<NodeAttributes, EdgeAttributes>({ multi: true }), []);
  const nodesById = useMemo(
    () => new Map((projection?.nodes ?? []).map((node) => [node.id, node])),
    [projection],
  );
  const drawable = useMemo(() => {
    if (!projection) return null;
    const placed = projection.nodes.filter((node) => state.positions[node.id]);
    const ids = new Set(placed.map((node) => node.id));
    const edges = projection.edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to));
    const degree = new Map<string, number>();
    for (const edge of edges) {
      degree.set(edge.from, (degree.get(edge.from) ?? 0) + 1);
      degree.set(edge.to, (degree.get(edge.to) ?? 0) + 1);
    }
    return { nodes: placed, edges, degree };
  }, [projection, state.positions]);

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
    const keep = new Set(drawable.nodes.map((node) => node.id));
    graph.forEachNode((id) => {
      if (!keep.has(id)) graph.dropNode(id);
    });
    for (const node of drawable.nodes) {
      const point = state.positions[node.id] as { x: number; y: number };
      const attributes = {
        id: node.id,
        x: point.x,
        y: point.y,
        label: node.label,
        kind: node.kind,
        degree: drawable.degree.get(node.id) ?? 0,
      };
      if (graph.hasNode(node.id)) graph.replaceNodeAttributes(node.id, attributes);
      else graph.addNode(node.id, attributes);
    }
    const edgeIds = new Set(drawable.edges.map((edge) => edge.id));
    graph.forEachEdge((id) => {
      if (!edgeIds.has(id)) graph.dropEdge(id);
    });
    for (const edge of drawable.edges) {
      if (!graph.hasEdge(edge.id)) {
        graph.addEdgeWithKey(edge.id, edge.from, edge.to, {
          tier: edge.tier,
          from: edge.from,
          to: edge.to,
        });
      }
    }
    // sigma starts once there is something to frame, so its first fit holds every node, and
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

  // The look: recoloured in place on every change, never rebuilt.
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const groupColour = useMemo(
    () => colourNodes(state.groups, projection?.nodes ?? []),
    [state.groups, projection],
  );
  const lit = useMemo(() => {
    if (!hoveredId || !drawable?.degree.has(hoveredId)) return null;
    const near = new Set([hoveredId]);
    for (const edge of drawable.edges) {
      if (edge.from === hoveredId) near.add(edge.to);
      if (edge.to === hoveredId) near.add(edge.from);
    }
    return near;
  }, [hoveredId, drawable]);
  const look: Look = useMemo(
    () => ({ skin, selected: selectedSet, hovered: hoveredId, lit, groupColour }),
    [skin, selectedSet, hoveredId, lit, groupColour],
  );
  const lookRef = useRef(look);
  lookRef.current = look;
  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun when sigma starts, to give it the current look
  useEffect(() => {
    renderer.current?.setStyles(stylesFor(look) as never);
  }, [look, rendererReady]);

  // Pointer: click selects (Shift adds, Ctrl or Cmd toggles), the empty canvas clears, hover
  // shows the tooltip and lights the node's neighbours in every view.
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

  // Keyboard, as the replay's map has it: arrows move a cursor between nodes, Enter selects it.
  const spoken = useRef<HTMLSpanElement>(null);
  const announce = (id: string) => {
    const node = nodesById.get(id);
    if (!node || !spoken.current) return;
    const links = drawable?.degree.get(id) ?? 0;
    spoken.current.textContent = `${node.label}, ${KIND_LABEL[node.kind]}, ${links} ${links === 1 ? "link" : "links"}`;
  };
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (cameraKey(event.nativeEvent, safeActions, selectedIds)) {
      event.preventDefault();
      return;
    }
    const sigma = renderer.current;
    const cursor = hoveredId && graph.hasNode(hoveredId) ? hoveredId : null;
    if (event.key === "Enter" && cursor) {
      event.preventDefault();
      store
        .getState()
        .select(
          [cursor],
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
    const start = cursor ?? selectedIds.find((id) => graph.hasNode(id)) ?? null;
    let next: string | null;
    if (!start) {
      const { width, height } = sigma.getDimensions();
      const centre = { x: width / 2, y: height / 2 };
      next = null;
      let best = Number.POSITIVE_INFINITY;
      graph.forEachNode((id) => {
        const point = screen(id);
        const distance = Math.hypot(point.x - centre.x, point.y - centre.y);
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
          <CameraControls actions={safeActions} selection={selectedIds} />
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
