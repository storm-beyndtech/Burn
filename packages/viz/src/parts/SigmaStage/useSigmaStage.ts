import type { SigmaSkin } from "@burn/themes";
import Graph from "graphology";
import {
  type KeyboardEvent,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Sigma from "sigma";
import type { SelectionStore } from "../../store/selection";
import { type CameraActions, cameraActions, cameraKey } from "../Camera";
import { nextNode, type ScreenPoint, selectMode } from "./keyboard";
import type { Palette } from "./palette";

type SigmaOptions = NonNullable<ConstructorParameters<typeof Sigma>[2]>;
/** The node and edge styles a view gives sigma, built from its look. */
export type SigmaStyles = SigmaOptions["styles"];
/** The view's sigma primitives: its edge paths, extremities and layers. */
export type SigmaPrimitives = SigmaOptions["primitives"];

/** A node as the stage takes it: an id and a place, plus whatever the view's styles read. */
export interface StageNode {
  id: string;
  x: number;
  y: number;
}
/** An edge as the stage takes it: an id and its two ends, plus whatever the view's styles read. */
export interface StageEdge {
  id: string;
  from: string;
  to: string;
}
/** What the stage draws; null draws nothing. Every edge's ends are among the nodes. */
export interface StageScene<N extends StageNode, E extends StageEdge> {
  nodes: readonly N[];
  edges: readonly E[];
}

/**
 * The flags a view's state rules read (`whenState`), and each item's: bit i of what `of` returns
 * is `names[i]`. The stage gives sigma an item's flags only when they change, so a hover, a
 * selection or a clock tick redoes only the items it touches.
 */
export interface StageFlags<T> {
  names: readonly string[];
  of: (attributes: T) => number;
}

/** sigma's state rule: while an item has `flag`, `values` override what the rules before it set. */
export function whenFlag(flag: string, values: Record<string, unknown>) {
  // biome-ignore lint/suspicious/noThenProperty: sigma's rule names its branch `then`
  return { whenState: flag, then: values };
}

export interface SigmaStageOptions<N extends StageNode, E extends StageEdge> {
  scene: StageScene<N, E> | null;
  /**
   * What sigma draws each item with: attribute bindings, plain values and rules on the items' own
   * data (`whenData`, `matchData`) and on their flags (`whenState`), never a function, which sigma
   * would have to re-run for every item at each pan, zoom or hover. A new one is installed whole,
   * which redoes every item, so colours belong in the palette.
   */
  styles: SigmaStyles;
  /**
   * The palette the styles and primitives take their colours from, and its colours: new ones (a
   * theme switch) repaint in place (BW-06-29).
   */
  palette?: Palette;
  colours?: Readonly<Record<string, string>>;
  /** The node flags `styles` reads; a new value re-reads every node's and passes on what changed. */
  nodeFlags?: StageFlags<N>;
  /** The edge flags `styles` reads, likewise. */
  edgeFlags?: StageFlags<E>;
  /** Read once, when sigma starts. */
  primitives: SigmaPrimitives;
  /** For the label font, which sigma waits for (it rasterises labels the first time it draws). */
  skin: SigmaSkin;
  store: SelectionStore;
  /** What the screen reader hears when the keyboard cursor lands on a node, or null for nothing. */
  describe: (id: string) => string | null;
  /**
   * The view is out of sight, behind another tab: new styles and flags wait, and the latest are
   * applied when it shows again, so a hidden canvas does no work for a hover or a selection
   * elsewhere.
   */
  paused?: boolean;
}

export interface SigmaStage<N extends StageNode, E extends StageEdge> {
  /** The drawn graph: one graphology instance for the view's life, kept in step in place. */
  graph: Graph<N, E>;
  /** For the element sigma draws into. */
  container: RefObject<HTMLDivElement | null>;
  /** sigma, once it has started; null before and after. */
  renderer: RefObject<Sigma | null>;
  /** sigma has started: effects that listen to it rerun on this. */
  ready: boolean;
  /** The node under the pointer and where, for the view's tooltip. */
  tip: { id: string; x: number; y: number } | null;
  /** Zoom, fit and focus; each does nothing before sigma starts. */
  camera: CameraActions;
  /** For the polite live region that speaks the keyboard cursor. */
  spoken: RefObject<HTMLSpanElement | null>;
  /**
   * The stage's keys: the camera's, Enter to select the keyboard cursor, Escape to clear the
   * selection, the arrows to move the cursor. Returns whether it handled the key.
   */
  onKey: (event: KeyboardEvent<HTMLElement>) => boolean;
}

export const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

/** sigma's settings for both views; under reduced motion the wheel and a drag's glide move at once. */
const settings = () => ({
  autoRescale: "once",
  renderEdgeLabels: false,
  labelRenderedSizeThreshold: 6,
  labelDensity: 0.6,
  stagePadding: 32,
  minCameraRatio: 0.02,
  maxCameraRatio: 8,
  gestureTarget: "graph",
  ...(prefersReducedMotion() && {
    zoomDuration: 0,
    inertiaDuration: 0,
    doubleClickZoomingDuration: 0,
  }),
});

/** The same attributes, value for value: replacing them would only make sigma redo the item. */
function sameAttributes(a: object, b: object) {
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((key) => left[key] === right[key]);
}

/**
 * At least this many items change, and more than stay: the change is applied in one pass
 * (`inOnePass`). sigma redoes each added or dropped item as it happens, which costs more than
 * drawing the result once when most of the scene is new, as when the global graph gives way to a
 * local one.
 */
export const ONE_PASS_CHANGES = 2_000;

/**
 * Brings `graph` in step with `scene` in place: drops what left, replaces the attributes of what
 * changed, adds what came. sigma, drawing `graph`, follows without starting over, and redoes only
 * the items whose attributes changed. A change past ONE_PASS_CHANGES goes through `onePass` when
 * one is given. Says what left, and whether the change went in one pass.
 */
export function syncGraph<N extends StageNode, E extends StageEdge>(
  graph: Graph<N, E>,
  scene: StageScene<N, E>,
  onePass?: (apply: () => void) => void,
): { goneNodes: string[]; goneEdges: string[]; onePass: boolean } {
  const nodeIds = new Set(scene.nodes.map((node) => node.id));
  const edgeIds = new Set(scene.edges.map((edge) => edge.id));
  const goneNodes = graph.filterNodes((id) => !nodeIds.has(id));
  const goneEdges = graph.filterEdges((id) => !edgeIds.has(id));
  const added =
    scene.nodes.filter((node) => !graph.hasNode(node.id)).length +
    scene.edges.filter((edge) => !graph.hasEdge(edge.id)).length;
  const changes = goneNodes.length + goneEdges.length + added;
  const kept = graph.order + graph.size - goneNodes.length - goneEdges.length;
  const apply = () => {
    for (const id of goneEdges) graph.dropEdge(id);
    for (const id of goneNodes) graph.dropNode(id);
    for (const node of scene.nodes) {
      if (!graph.hasNode(node.id)) graph.addNode(node.id, node);
      else if (!sameAttributes(graph.getNodeAttributes(node.id), node))
        graph.replaceNodeAttributes(node.id, node);
    }
    for (const edge of scene.edges) {
      if (!graph.hasEdge(edge.id)) graph.addEdgeWithKey(edge.id, edge.from, edge.to, edge);
      else if (!sameAttributes(graph.getEdgeAttributes(edge.id), edge))
        graph.replaceEdgeAttributes(edge.id, edge);
    }
  };
  const whole = onePass !== undefined && changes >= ONE_PASS_CHANGES && changes > kept;
  if (whole) onePass(apply);
  else apply();
  return { goneNodes, goneEdges, onePass: whole };
}

/**
 * Applies a change to the graph sigma draws in one pass: sigma lets go of the graph, the change
 * reaches no listener, and sigma takes the graph back and draws it once. The extent sigma framed
 * the graph with is pinned first, so every node stays where it was on screen. sigma lets go of
 * every item's state with the graph: the stage gives the flags again after.
 */
export function inOnePass(sigma: Sigma, graph: Graph, apply: () => void) {
  sigma.setCustomBBox(sigma.getCustomBBox() ?? sigma.getBBox());
  sigma.setGraph(new Graph({ multi: true }) as never);
  apply();
  sigma.setGraph(graph as never);
}

/**
 * Gives sigma the flags of every item whose flags changed since `known` (by id, absent for none),
 * and records them there. Items with the same new flags go in one call to `set`.
 */
export function markItems<T>(
  each: (callback: (id: string, attributes: T) => void) => void,
  flags: StageFlags<T>,
  known: Map<string, number>,
  set: (ids: string[], state: Record<string, boolean>) => void,
) {
  const changed = new Map<number, string[]>();
  each((id, attributes) => {
    const code = flags.of(attributes);
    if ((known.get(id) ?? 0) === code) return;
    if (code === 0) known.delete(id);
    else known.set(id, code);
    const ids = changed.get(code);
    if (ids) ids.push(id);
    else changed.set(code, [id]);
  });
  for (const [code, ids] of changed)
    set(ids, Object.fromEntries(flags.names.map((name, bit) => [name, (code & (1 << bit)) !== 0])));
}

/** This many nodes a frame have their labels' colour read again after a theme switch. */
export const REPAINT_SLICE = 2_000;

/**
 * Draws with the palette's new colours at once: the shaders look nodes and links up in it, so only
 * labels, whose colour sigma keeps, are read again. Those on screen go first, in the same frame;
 * the rest follow a slice a frame, then `done`. Returns what stops the rest.
 */
export function repaint(sigma: Sigma, graph: Graph, done: () => void): () => void {
  const read = (nodes: string[]) =>
    sigma.refresh({ partialGraph: { nodes }, skipIndexation: true, schedule: true });
  const shown = sigma.getNodeDisplayedLabels();
  read([...shown].filter((id) => graph.hasNode(id)));
  const rest = graph.nodes().filter((id) => !shown.has(id));
  let frame = 0;
  let at = 0;
  const next = () => {
    if (at >= rest.length) {
      done();
      return;
    }
    frame = requestAnimationFrame(() => {
      read(rest.slice(at, at + REPAINT_SLICE).filter((id) => graph.hasNode(id)));
      at += REPAINT_SLICE;
      next();
    });
  };
  next();
  return () => cancelAnimationFrame(frame);
}

/** Whether the label font has loaded; true at once where the page can't tell. */
function useFontReady(font: string, size: number) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    const fonts = typeof document === "undefined" ? undefined : document.fonts;
    if (!fonts?.load) {
      setReady(true);
      return;
    }
    fonts
      .load(`${size}px ${font}`)
      .catch(() => [])
      .then(() => {
        if (live) setReady(true);
      });
    return () => {
      live = false;
    };
  }, [font, size]);
  return ready;
}

/**
 * GraphView's sigma plumbing (BW-06-21; OperationMap draws its own canvas since BW-06-28): sigma starts once the scene has
 * nodes and the label font has loaded, the graph follows the scene in place, a new look restyles
 * in place, the pointer reads and writes the shared selection, the arrows move a keyboard cursor
 * between nodes, and the camera actions wait for sigma. The view keeps only what it draws.
 */
export function useSigmaStage<N extends StageNode, E extends StageEdge>({
  scene,
  styles,
  palette,
  colours,
  nodeFlags,
  edgeFlags,
  primitives,
  skin,
  store,
  describe,
  paused = false,
}: SigmaStageOptions<N, E>): SigmaStage<N, E> {
  const graph = useMemo(() => new Graph<N, E>({ multi: true }), []);
  const container = useRef<HTMLDivElement>(null);
  const renderer = useRef<Sigma | null>(null);
  const [ready, setReady] = useState(false);
  const fontReady = useFontReady(skin.label.font, skin.label.size);
  const stylesRef = useRef(styles);
  stylesRef.current = styles;
  // The declaration sigma holds, and the flags it was last given, by item.
  const installed = useRef<SigmaStyles>(undefined);
  const known = useRef({ nodes: new Map<string, number>(), edges: new Map<string, number>() });
  // Bumped when the graph changes, so the flags are read again for what came.
  const [drawn, setDrawn] = useState(0);
  const primitivesRef = useRef(primitives);
  primitivesRef.current = primitives;

  useEffect(() => {
    if (!scene) {
      graph.clear();
      known.current.nodes.clear();
      known.current.edges.clear();
      return;
    }
    const sigma = renderer.current;
    const synced = syncGraph(
      graph,
      scene,
      sigma ? (apply) => inOnePass(sigma, graph, apply) : undefined,
    );
    // sigma forgets the state of what left, and of everything when it let go of the graph.
    const { nodes, edges } = known.current;
    if (synced.onePass) {
      nodes.clear();
      edges.clear();
    } else {
      for (const id of synced.goneNodes) nodes.delete(id);
      for (const id of synced.goneEdges) edges.delete(id);
    }
    setDrawn((count) => count + 1);
    // sigma starts once there is something to frame, so its first fit holds every node, and once
    // the label font has loaded, since sigma rasterises labels when it first draws them.
    if (!renderer.current && container.current && graph.order > 0 && fontReady) {
      installed.current = stylesRef.current;
      const options = {
        primitives: primitivesRef.current,
        styles: stylesRef.current,
        settings: settings(),
      };
      renderer.current = new Sigma(graph as never, container.current, options as never);
      setReady(true);
    }
  }, [scene, graph, fontReady]);

  useEffect(
    () => () => {
      renderer.current?.kill();
      renderer.current = null;
    },
    [],
  );

  // New colours (a theme switch): the palette, then the labels. A scene change part way through
  // starts the labels again, since what it brought isn't in sigma's buffers yet.
  const painted = useRef(colours);
  const owed = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun when sigma starts and when the graph changes
  useEffect(() => {
    if (!palette || !colours || paused) return;
    if (painted.current !== colours) {
      painted.current = colours;
      palette.paint(colours);
      owed.current = true;
    }
    const sigma = renderer.current;
    if (!sigma || !owed.current) return;
    return repaint(sigma, graph as never, () => {
      owed.current = false;
    });
  }, [palette, colours, ready, paused, drawn]);

  // New styles are installed whole. While paused, nothing is told; the styles in
  // force when it unpauses are.
  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun when sigma starts, to give it the current styles
  useEffect(() => {
    const sigma = renderer.current;
    if (!sigma || paused || installed.current === styles) return;
    installed.current = styles;
    sigma.setStyles(styles as never);
  }, [styles, ready, paused]);

  // Flags: every item is read, and sigma hears only of those whose flags changed.
  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun when sigma starts and when the graph changes
  useEffect(() => {
    const sigma = renderer.current;
    if (!sigma || paused || !nodeFlags) return;
    markItems<N>(
      (callback) => graph.forEachNode(callback),
      nodeFlags,
      known.current.nodes,
      (ids, state) => sigma.setNodesState(ids, state as never),
    );
  }, [nodeFlags, ready, paused, drawn]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun when sigma starts and when the graph changes
  useEffect(() => {
    const sigma = renderer.current;
    if (!sigma || paused || !edgeFlags) return;
    markItems<E>(
      (callback) => graph.forEachEdge((id, attributes) => callback(id, attributes)),
      edgeFlags,
      known.current.edges,
      (ids, state) => sigma.setEdgesState(ids, state as never),
    );
  }, [edgeFlags, ready, paused, drawn]);

  // Pointer: a click selects (Shift adds, Ctrl or Cmd toggles), the empty canvas clears, hover
  // shows the tooltip and lights the node in every view.
  const [tip, setTip] = useState<{ id: string; x: number; y: number } | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun when sigma starts, to listen to it
  useEffect(() => {
    const sigma = renderer.current;
    if (!sigma) return;
    const click = ({
      node,
      event,
    }: {
      node: string;
      event: { original: MouseEvent | TouchEvent };
    }) => store.getState().select([node], selectMode(event.original));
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
  }, [ready, store]);

  const camera = useMemo(() => {
    const actions = cameraActions({
      getCamera: () => (renderer.current as Sigma).getCamera(),
      getGraph: () => graph as never,
      graphToFramedGraph: (point) =>
        renderer.current ? renderer.current.graphToFramedGraph(point) : point,
    });
    const started = (act: () => void) => () => {
      if (renderer.current) act();
    };
    const safe: CameraActions = {
      zoomIn: started(actions.zoomIn),
      zoomOut: started(actions.zoomOut),
      fit: started(actions.fit),
      focus: (ids) => started(() => actions.focus(ids))(),
    };
    return safe;
  }, [graph]);

  const spoken = useRef<HTMLSpanElement>(null);
  const describeRef = useRef(describe);
  describeRef.current = describe;
  const onKey = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      const { selectedIds, hoveredId } = store.getState();
      if (cameraKey(event.nativeEvent, camera, selectedIds)) {
        event.preventDefault();
        return true;
      }
      const current = hoveredId && graph.hasNode(hoveredId) ? hoveredId : null;
      if (event.key === "Enter" && current) {
        event.preventDefault();
        store.getState().select([current], selectMode(event));
        return true;
      }
      if (event.key === "Escape") {
        if (selectedIds.length === 0) return false;
        event.preventDefault();
        store.getState().clearSelection();
        return true;
      }
      const sigma = renderer.current;
      if (!event.key.startsWith("Arrow") || !sigma || graph.order === 0) return false;
      event.preventDefault();
      const points = new Map<string, ScreenPoint>();
      graph.forEachNode((id, attributes) => {
        points.set(id, sigma.graphToViewport({ x: attributes.x, y: attributes.y }));
      });
      const start = current ?? selectedIds.find((id) => graph.hasNode(id)) ?? null;
      const { width, height } = sigma.getDimensions();
      const next = nextNode(points, start, event.key, { x: width / 2, y: height / 2 });
      if (next) {
        store.getState().hover(next);
        const words = describeRef.current(next);
        if (words !== null && spoken.current) spoken.current.textContent = words;
      }
      return true;
    },
    [store, camera, graph],
  );

  return { graph, container, renderer, ready, tip, camera, spoken, onKey };
}
