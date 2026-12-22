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

export interface SigmaStageOptions<N extends StageNode, E extends StageEdge> {
  scene: StageScene<N, E> | null;
  /** Rebuilt by the view when its look changes; the stage hands each new one to sigma in place. */
  styles: SigmaStyles;
  /** Read once, when sigma starts. */
  primitives: SigmaPrimitives;
  /** For the label font, which sigma waits for (it rasterises labels the first time it draws). */
  skin: SigmaSkin;
  store: SelectionStore;
  /** What the screen reader hears when the keyboard cursor lands on a node, or null for nothing. */
  describe: (id: string) => string | null;
  /**
   * The view is out of sight, behind another tab: new looks wait, and the latest is applied when
   * it shows again, so a hidden canvas does no work for a hover or a selection elsewhere.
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

type StyleGroup = Record<string, unknown>;
type StyleGroups = Partial<Record<"nodes" | "edges" | "stage", StyleGroup>>;
const GROUPS = ["nodes", "edges", "stage"] as const;

/** A value the live declaration reads afresh from each look: a function or a plain value. */
const followed = (value: unknown) => typeof value === "function" || typeof value !== "object";

/**
 * Whether one live declaration serves both looks: the same groups and keys, and the same bindings
 * (such as `x: { attribute: "x" }`) where a look gives an object rather than a value.
 */
export function sameShape(a: SigmaStyles, b: SigmaStyles): boolean {
  const left = (a ?? {}) as StyleGroups;
  const right = (b ?? {}) as StyleGroups;
  return GROUPS.every((name) => {
    const one = left[name];
    const other = right[name];
    if (!one || !other) return one === other;
    const keys = Object.keys(one);
    if (keys.length !== Object.keys(other).length) return false;
    return keys.every((key) => {
      if (!(key in other)) return false;
      const [x, y] = [one[key], other[key]];
      if (followed(x) && followed(y)) return true;
      return JSON.stringify(x) === JSON.stringify(y);
    });
  });
}

/**
 * The declaration sigma installs once: every function or plain value in it reads the current
 * look's (`current`), and bindings stay as `template` gives them. sigma counts a function as
 * reading the graph's state, so a change to that state re-evaluates every node and edge in
 * place, which costs far less than `setStyles`: that re-indexes the whole graph.
 */
export function liveStyles(current: { readonly current: SigmaStyles }, template: SigmaStyles) {
  const live: StyleGroups = {};
  const groups = (template ?? {}) as StyleGroups;
  for (const name of GROUPS) {
    const group = groups[name];
    if (!group) continue;
    live[name] = Object.fromEntries(
      Object.entries(group).map(([key, value]) => {
        if (!followed(value)) return [key, value];
        return [
          key,
          (...args: unknown[]) => {
            const now = ((current.current ?? {}) as StyleGroups)[name]?.[key];
            return typeof now === "function" ? now(...args) : now;
          },
        ];
      }),
    );
  }
  return live as SigmaStyles;
}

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
 * one is given.
 */
export function syncGraph<N extends StageNode, E extends StageEdge>(
  graph: Graph<N, E>,
  scene: StageScene<N, E>,
  onePass?: (apply: () => void) => void,
) {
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
  if (onePass && changes >= ONE_PASS_CHANGES && changes > kept) onePass(apply);
  else apply();
}

/**
 * Applies a change to the graph sigma draws in one pass: sigma lets go of the graph, the change
 * reaches no listener, and sigma takes the graph back and draws it once. The extent sigma framed
 * the graph with is pinned first, so every node stays where it was on screen.
 */
export function inOnePass(sigma: Sigma, graph: Graph, apply: () => void) {
  sigma.setCustomBBox(sigma.getCustomBBox() ?? sigma.getBBox());
  sigma.setGraph(new Graph({ multi: true }) as never);
  apply();
  sigma.setGraph(graph as never);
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
 * The sigma plumbing GraphView and OperationMap share (BW-06-21): sigma starts once the scene has
 * nodes and the label font has loaded, the graph follows the scene in place, a new look restyles
 * in place, the pointer reads and writes the shared selection, the arrows move a keyboard cursor
 * between nodes, and the camera actions wait for sigma. The view keeps only what it draws.
 */
export function useSigmaStage<N extends StageNode, E extends StageEdge>({
  scene,
  styles,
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
  // The look sigma's live declaration was built from, the last look sigma was told about, and the
  // graph-state stamp that tells it a new look is in.
  const installed = useRef<SigmaStyles>(undefined);
  const applied = useRef<SigmaStyles>(undefined);
  const stamp = useRef(0);
  const primitivesRef = useRef(primitives);
  primitivesRef.current = primitives;

  useEffect(() => {
    if (!scene) {
      graph.clear();
      return;
    }
    const sigma = renderer.current;
    syncGraph(graph, scene, sigma ? (apply) => inOnePass(sigma, graph, apply) : undefined);
    // sigma starts once there is something to frame, so its first fit holds every node, and once
    // the label font has loaded, since sigma rasterises labels when it first draws them.
    if (!renderer.current && container.current && graph.order > 0 && fontReady) {
      installed.current = stylesRef.current;
      applied.current = stylesRef.current;
      const options = {
        primitives: primitivesRef.current,
        styles: liveStyles(stylesRef, stylesRef.current),
        customGraphState: { look: stamp.current },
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

  // A new look restyles in place: the live declaration already reads it, and a new stamp in the
  // graph's state has sigma re-evaluate every item at its next frame. Only a look of another
  // shape (new keys or bindings) installs a new declaration. While paused, nothing is told; the
  // look in force when it unpauses is.
  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun when sigma starts, to give it the current look
  useEffect(() => {
    const sigma = renderer.current;
    if (!sigma || paused || applied.current === styles) return;
    applied.current = styles;
    if (installed.current !== undefined && sameShape(installed.current, styles)) {
      stamp.current += 1;
      sigma.setGraphState({ look: stamp.current } as never);
      return;
    }
    installed.current = styles;
    sigma.setStyles(liveStyles(stylesRef, styles) as never);
  }, [styles, ready, paused]);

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
