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
import { Slots } from "./mask";
import type { Palette } from "./palette";
import { createPull, type Place, type Pull } from "./pull";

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
  /**
   * What this scene is a part of. While the next scene names the same whole, an item it leaves out
   * is kept hidden rather than dropped, so a filter and its return cost little (BW-06-29). Links
   * of one whole keep their attributes from scene to scene; only nodes may change.
   */
  whole?: object | undefined;
}

/**
 * The flags a view's state rules read (`whenState`), and each item's: bit i of what `of` returns
 * is `names[i]`. The stage gives sigma an item's flags only when they change, so a hover, a
 * selection or a clock tick redoes only the items it touches.
 */
export interface StageFlags<T> {
  names: readonly string[];
  of: (attributes: T) => number;
  /** No item has a flag now, so none needs reading unless one had. */
  none?: boolean;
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
  /** Told after each frame sigma draws: the camera or the graph may have moved. */
  onDraw?: (sigma: Sigma, graph: Graph<N, E>) => void;
  /**
   * The analyst dragged nodes: the new places of every node that moved, when the drag ends and again
   * when all has settled. Dragging a selected node takes the whole selection. The nodes near by
   * settle round the dragged ones (`pull.ts`, BW-06-47). Without this nodes can't be dragged.
   */
  onMove?: (places: Readonly<Record<string, { x: number; y: number }>>) => void;
  /**
   * How a link pulls when a node is dragged: `home` ties a node to its hub, `lean` only draws the
   * two nearer, null does nothing. All of them tie by default.
   */
  pulls?: (edge: E) => "home" | "lean" | null;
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

/** Past this many links, names step aside while the view moves, or its frames would run late. */
const STILL_LABELS_ABOVE = 4_000;
/** How far round a dot, in pixels, the pointer still takes it. */
const REACH = 6;
/** A press that travels no further than this, in pixels, is a click, however shaky the hand. */
const CLICK_TRAVEL = 5;

/** sigma's settings for both views; under reduced motion the wheel and a drag's glide move at once. */
const settings = () => ({
  autoRescale: "once",
  // In pixels, so a dot is as large in a wide layout as in a tight one.
  itemSizesReference: "screen",
  renderEdgeLabels: false,
  nodePickingPadding: REACH,
  // sigma counts mouse events, and a quick mouse sends three within a pixel: `isClick` measures.
  draggedEventsTolerance: Number.POSITIVE_INFINITY,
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

/** `held` has every attribute of `item`, value for value. */
function holds(held: object, item: object) {
  const left = held as Record<string, unknown>;
  const right = item as Record<string, unknown>;
  for (const key in right) if (left[key] !== right[key]) return false;
  return true;
}
/** The same attributes: replacing them would only make sigma redo the item. */
const sameAttributes = (a: object, b: object) => holds(a, b) && holds(b, a);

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
 * one is given. Says what left, or that the change went in one pass, which starts the graph over.
 */
export function syncGraph<N extends StageNode, E extends StageEdge>(
  graph: Graph<N, E>,
  scene: StageScene<N, E>,
  onePass?: (apply: () => void) => void,
): { goneNodes: string[]; goneEdges: string[]; onePass: boolean } {
  const startOver = (pass: (apply: () => void) => void) => {
    pass(() => {
      graph.clear();
      for (const node of scene.nodes) graph.addNode(node.id, node);
      for (const edge of scene.edges) graph.addEdgeWithKey(edge.id, edge.from, edge.to, edge);
    });
    return { goneNodes: [], goneEdges: [], onePass: true };
  };
  // At most the whole scene stays, so a much larger graph is mostly leaving: no need to compare.
  const [held, next] = [graph.order + graph.size, scene.nodes.length + scene.edges.length];
  if (onePass && held - next >= ONE_PASS_CHANGES && held - next > next) return startOver(onePass);
  const nodeIds = new Set(scene.nodes.map((node) => node.id));
  const edgeIds = new Set(scene.edges.map((edge) => edge.id));
  const goneNodes = graph.filterNodes((id) => !nodeIds.has(id));
  const goneEdges = graph.filterEdges((id) => !edgeIds.has(id));
  const added =
    scene.nodes.filter((node) => !graph.hasNode(node.id)).length +
    scene.edges.filter((edge) => !graph.hasEdge(edge.id)).length;
  const changes = goneNodes.length + goneEdges.length + added;
  const kept = held - goneNodes.length - goneEdges.length;
  if (onePass && changes >= ONE_PASS_CHANGES && changes > kept) return startOver(onePass);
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
  return { goneNodes, goneEdges, onePass: false };
}

/** sigma's state for a node a filter hides, which keeps its label off the canvas. */
const PARKED = "parked";
/** The view's styles, and last a rule for the labels of what a filter hides. */
function withParking(styles: SigmaStyles): SigmaStyles {
  const { nodes, ...rest } = styles as Record<string, unknown>;
  const rules = Array.isArray(nodes) ? nodes : nodes ? [nodes] : [];
  return {
    ...rest,
    nodes: [...rules, whenFlag(PARKED, { labelVisibility: "hidden" })],
  } as unknown as SigmaStyles;
}

/** What the stage holds of a whole: each item's slot in the palette's masks. */
export interface Held {
  nodes: Slots;
  edges: Slots;
  /** The nodes sigma was told are parked. */
  parked: Set<string>;
}

/** The scene with each item's slot, which the shaders read, in its attributes. */
function slotted<N extends StageNode, E extends StageEdge>(
  scene: StageScene<N, E>,
  held: Held,
): StageScene<N, E> {
  return {
    nodes: scene.nodes.map((node) => ({ ...node, slot: held.nodes.of(node.id) })),
    edges: scene.edges.map((edge) => ({ ...edge, slot: held.edges.of(edge.id) })),
  };
}

/**
 * Shows another part of the same whole (a filter): the palette's masks hide what `scene` leaves
 * out and show what it has back, so sigma redoes only the nodes whose look changed, and the
 * labels on screen that go. The other labels wait for `settleLabels`. Attributes that don't move
 * a node are written without graphology's event, which would have sigma process every node.
 */
export function filterScene<N extends StageNode, E extends StageEdge>(
  sigma: Pick<Sigma, "setNodesState" | "refresh" | "scheduleRender" | "getNodeDisplayedLabels">,
  graph: Graph<N, E>,
  scene: StageScene<N, E>,
  held: Held,
  palette: Palette,
) {
  const restyled: string[] = [];
  for (const node of scene.nodes) {
    const { id } = node;
    if (!graph.hasNode(id)) {
      graph.addNode(id, { ...node, slot: held.nodes.of(id) });
      continue;
    }
    const drawn = graph.getNodeAttributes(id);
    if (holds(drawn, node)) continue;
    const moves = drawn.x !== node.x || drawn.y !== node.y;
    if (moves) graph.replaceNodeAttributes(id, { ...node, slot: held.nodes.of(id) });
    else {
      Object.assign(drawn, node);
      restyled.push(id);
    }
  }
  for (const edge of scene.edges)
    if (!graph.hasEdge(edge.id))
      graph.addEdgeWithKey(edge.id, edge.from, edge.to, { ...edge, slot: held.edges.of(edge.id) });
  palette.nodeMask.set(held.nodes.show(scene.nodes));
  palette.edgeMask.set(held.edges.show(scene.edges));
  if (restyled.length > 0)
    sigma.refresh({ partialGraph: { nodes: restyled }, skipIndexation: true, schedule: true });
  const labels = [...sigma.getNodeDisplayedLabels()].filter(
    (id) => !held.nodes.shows(id) && !held.parked.has(id),
  );
  for (const id of labels) held.parked.add(id);
  if (labels.length > 0) sigma.setNodesState(labels, { [PARKED]: true } as never);
  sigma.scheduleRender();
}

/** How long after the last filter the labels settle. */
export const SETTLE_MS = 100;

/**
 * Settles the labels after a filter: tells sigma which nodes are parked, a slice a frame, then has
 * it index the nodes once more, since it picks the labels that fit from a grid hidden nodes would
 * still fill. That takes as long as a filter itself, so it waits until the filters rest. Returns
 * what stops it.
 */
export function settleLabels(
  sigma: Pick<Sigma, "setNodesState" | "refresh">,
  graph: Graph,
  held: Held,
): () => void {
  let stop = () => {};
  const timer = setTimeout(() => {
    const changed: string[] = [];
    graph.forEachNode((id) => {
      if (held.nodes.shows(id) === held.parked.has(id)) changed.push(id);
    });
    stop = inSlices(
      changed,
      (ids) => {
        const [gone, back] = [true, false].map((hidden) =>
          ids.filter((id) => graph.hasNode(id) && held.nodes.shows(id) !== hidden),
        ) as [string[], string[]];
        for (const id of gone) held.parked.add(id);
        for (const id of back) held.parked.delete(id);
        if (gone.length > 0) sigma.setNodesState(gone, { [PARKED]: true } as never);
        if (back.length > 0) sigma.setNodesState(back, { [PARKED]: false } as never);
      },
      () => {
        const first = graph.nodes()[0];
        if (first !== undefined)
          sigma.refresh({ partialGraph: { nodes: [first] }, schedule: true });
      },
    );
  }, SETTLE_MS);
  return () => {
    clearTimeout(timer);
    stop();
  };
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

/** At most this many items take new flags in one frame. */
export const MARK_SLICE = 2_000;

/**
 * Gives sigma the flags of every item whose flags changed since `known` (by id, absent for none),
 * and records them there. Items with the same new flags go in one call to `set`. sigma reads each
 * item's style again, a third of a second for a hub with twenty thousand links, so past
 * `MARK_SLICE` the rest follow a slice a frame. Returns what stops them: `known` holds only what
 * sigma was told, so the next call picks up from there.
 */
export function markItems<T>(
  each: (callback: (id: string, attributes: T) => void) => void,
  flags: StageFlags<T>,
  known: Map<string, number>,
  set: (ids: string[], state: Record<string, boolean>) => void,
): () => void {
  const changed = new Map<number, string[]>();
  each((id, attributes) => {
    const code = flags.of(attributes);
    if ((known.get(id) ?? 0) === code) return;
    const ids = changed.get(code);
    if (ids) ids.push(id);
    else changed.set(code, [id]);
  });
  const queue = [...changed];
  let frame = 0;
  const slice = () => {
    let room = MARK_SLICE;
    while (room > 0) {
      const next = queue[0];
      if (!next) return;
      const [code, left] = next;
      const ids = left.length > room ? left.splice(0, room) : left;
      if (ids === left) queue.shift();
      room -= ids.length;
      for (const id of ids) {
        if (code === 0) known.delete(id);
        else known.set(id, code);
      }
      set(
        ids,
        Object.fromEntries(flags.names.map((name, bit) => [name, (code & (1 << bit)) !== 0])),
      );
    }
    if (queue.length > 0) frame = requestAnimationFrame(slice);
  };
  slice();
  return () => cancelAnimationFrame(frame);
}

/** This many nodes a frame have their label read again, after a theme switch or a filter. */
export const REPAINT_SLICE = 2_000;

/** Hands `read` the ids a slice a frame, then calls `done`. Returns what stops the rest. */
function inSlices(ids: readonly string[], read: (slice: string[]) => void, done: () => void) {
  let frame = 0;
  let at = 0;
  const next = () => {
    if (at >= ids.length) {
      done();
      return;
    }
    frame = requestAnimationFrame(() => {
      read(ids.slice(at, at + REPAINT_SLICE));
      at += REPAINT_SLICE;
      next();
    });
  };
  next();
  return () => cancelAnimationFrame(frame);
}

/**
 * Draws with the palette's new colours at once: the shaders look nodes and links up in it, so only
 * labels, whose colour sigma keeps, are read again. Those on screen go first, in the same frame;
 * the rest follow a slice a frame, then `done`. Returns what stops the rest.
 */
export function repaint(sigma: Sigma, graph: Graph, done: () => void): () => void {
  const read = (ids: string[]) =>
    sigma.refresh({
      partialGraph: { nodes: ids.filter((id) => graph.hasNode(id)) },
      skipIndexation: true,
      schedule: true,
    });
  const shown = sigma.getNodeDisplayedLabels();
  read([...shown]);
  return inSlices(
    graph.nodes().filter((id) => !shown.has(id)),
    read,
    done,
  );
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

/** A hidden view's sigma waits for the analyst to be still this long. */
export const START_QUIET_MS = 1_000;
const INPUTS = ["pointermove", "pointerdown", "wheel", "keydown"] as const;

/**
 * Whether sigma may start: at once in a view that shows. Starting compiles shaders and fills
 * buffers, which stops the page for a second on a large case, so a view behind another tab waits
 * for a pause in the analyst's work, or for its tab.
 */
function useDue(paused: boolean) {
  const [due, setDue] = useState(!paused);
  useEffect(() => {
    if (due) return;
    if (!paused) {
      setDue(true);
      return;
    }
    let timer = 0;
    const wait = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setDue(true), START_QUIET_MS);
    };
    wait();
    for (const input of INPUTS) {
      window.addEventListener(input, wait, { capture: true, passive: true });
    }
    return () => {
      window.clearTimeout(timer);
      for (const input of INPUTS) window.removeEventListener(input, wait, { capture: true });
    };
  }, [due, paused]);
  return due;
}

/** The least a node moves on the canvas, in layout units. */
const HAIR = 0.03;

/** Writes where the pull has the nodes that follow a drag, and returns the ones that moved. */
function writePlaces(graph: unknown, { places, fixed }: Pull): string[] {
  const drawn = graph as Graph<StageNode>;
  const moved: string[] = [];
  for (const [id, { x, y }] of places) {
    if (fixed.has(id) || !drawn.hasNode(id)) continue;
    const at = drawn.getNodeAttributes(id);
    // Less than a hair isn't seen, and any move costs a redraw.
    if (Math.abs(at.x - x) + Math.abs(at.y - y) <= HAIR) continue;
    at.x = x;
    at.y = y;
    moved.push(id);
  }
  return moved;
}

/** Tells sigma that places changed: it reads every node's again and indexes them all. */
function placesChanged(graph: unknown) {
  (graph as Graph<StageNode>).updateEachNodeAttributes((_, at) => at, { attributes: ["x", "y"] });
}

/** Up to this many nodes, all of them are drawn well within a frame. */
const SMALL = 3_000;
/** Past this share of the nodes, reading each one's style again costs more than indexing them all. */
const MOVED_MOST = 0.3;
const isMost = (graph: unknown, moved: readonly string[]) =>
  moved.length > (graph as Graph).order * MOVED_MOST;

/**
 * Draws nodes a drag moved, and only those: indexing every node again took most of a large case's
 * frame. The index serves labels and new items, and the scene that follows the drop brings it up to
 * date. While sigma has yet to draw a change of scene it doesn't know every node, so it does all.
 */
function drawMoved(sigma: Sigma, graph: unknown, moved: string[], drawn: boolean) {
  if (moved.length === 0) return;
  if (!drawn || isMost(graph, moved)) placesChanged(graph);
  else sigma.refresh({ partialGraph: { nodes: moved }, skipIndexation: true, schedule: true });
}

/**
 * A new scene while nodes settle. With the places the view was told last, the settling goes on from
 * where it is; with others (Re-layout, an undo) it is over, and the scene's places stand.
 */
function keepPulling<N extends StageNode, E extends StageEdge>(
  now: { current: { pull: Pull; told: Map<string, Place>; frame: number } | undefined },
  graph: Graph<N, E>,
  scene: StageScene<N, E>,
) {
  if (!now.current) return;
  const { pull, told, frame } = now.current;
  const moved = scene.nodes.some(({ id, x, y }) => {
    const last = told.get(id);
    return last !== undefined && (last.x !== x || last.y !== y);
  });
  if (moved) {
    cancelAnimationFrame(frame);
    now.current = undefined;
  } else if (writePlaces(graph, pull).length > 0) placesChanged(graph);
}

/**
 * GraphView's sigma plumbing (BW-06-21; OperationMap draws its own canvas since BW-06-28): sigma
 * starts once the scene has nodes and the label font has loaded, the graph follows the scene in place, a new look restyles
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
  onDraw,
  onMove,
  pulls,
}: SigmaStageOptions<N, E>): SigmaStage<N, E> {
  const graph = useMemo(() => new Graph<N, E>({ multi: true }), []);
  const container = useRef<HTMLDivElement>(null);
  const renderer = useRef<Sigma | null>(null);
  const [ready, setReady] = useState(false);
  const paletteRef = useRef(palette);
  paletteRef.current = palette;
  const fontReady = useFontReady(skin.label.font, skin.label.size);
  const due = useDue(paused);
  const masked = palette !== undefined;
  const look = useMemo(() => (masked ? withParking(styles) : styles), [masked, styles]);
  const stylesRef = useRef(look);
  stylesRef.current = look;
  // The declaration sigma holds, and the flags it was last given, by item.
  const installed = useRef<SigmaStyles>(undefined);
  const known = useRef({ nodes: new Map<string, number>(), edges: new Map<string, number>() });
  // What a filter left out, and what the scene drawn is a part of.
  const heldRef = useRef<Held>(undefined);
  heldRef.current ??= { nodes: new Slots(), edges: new Slots(), parked: new Set() };
  const held = heldRef.current;
  const whole = useRef<object>(undefined);
  // Bumped when the graph changes, so the flags are read again for what came.
  const [drawn, setDrawn] = useState(0);
  const primitivesRef = useRef(primitives);
  primitivesRef.current = primitives;

  const crowdedRef = useRef(false);
  // Whether sigma has drawn the graph as it stands: until then it can't redraw a node by itself.
  const drawnRef = useRef(false);
  const pullRef = useRef<{ pull: Pull; told: Map<string, Place>; frame: number; owed: number }>(
    undefined,
  );
  const pullsRef = useRef(pulls);
  pullsRef.current = pulls;
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const onDrawRef = useRef(onDraw);
  onDrawRef.current = onDraw;
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  useEffect(() => {
    drawnRef.current = false;
    const paletteNow = paletteRef.current;
    if (!scene) {
      graph.clear();
      known.current.nodes.clear();
      known.current.edges.clear();
      held.nodes.show([]);
      held.edges.show([]);
      held.parked.clear();
      return;
    }
    const sigma = renderer.current;
    const same = scene.whole !== undefined && scene.whole === whole.current;
    whole.current = scene.whole;
    if (sigma && same && paletteNow) {
      filterScene(sigma, graph, scene, held, paletteNow);
      keepPulling(pullRef, graph, scene);
      setDrawn((count) => count + 1);
      return settleLabels(sigma, graph as never, held);
    }
    const synced = syncGraph(
      graph,
      slotted(scene, held),
      sigma ? (apply) => inOnePass(sigma, graph, apply) : undefined,
    );
    keepPulling(pullRef, graph, scene);
    // sigma forgets the state of what left, and of everything when it let go of the graph.
    const crowded = graph.size > STILL_LABELS_ABOVE;
    if (sigma && crowdedRef.current !== crowded) sigma.setSetting("hideLabelsOnMove", crowded);
    crowdedRef.current = crowded;
    const { nodes, edges } = known.current;
    if (synced.onePass) {
      nodes.clear();
      edges.clear();
    } else {
      for (const id of synced.goneNodes) nodes.delete(id);
      for (const id of synced.goneEdges) edges.delete(id);
      const back = [...held.parked].filter((id) => graph.hasNode(id));
      if (back.length > 0) sigma?.setNodesState(back, { [PARKED]: false } as never);
    }
    held.parked.clear();
    // Nothing is hidden in a whole drawn afresh.
    const [nodeBytes, edgeBytes] = [held.nodes.show(scene.nodes), held.edges.show(scene.edges)];
    if (paletteNow) {
      paletteNow.nodeMask.set(nodeBytes);
      paletteNow.edgeMask.set(edgeBytes);
      sigma?.scheduleRender();
    }
    setDrawn((count) => count + 1);
    // sigma starts once there is something to frame, so its first fit holds every node, and once
    // the label font has loaded, since sigma rasterises labels when it first draws them. In a view
    // behind another tab it also waits for a quiet moment.
    if (!renderer.current && container.current && graph.order > 0 && fontReady && due) {
      installed.current = stylesRef.current;
      const options = {
        primitives: primitivesRef.current,
        styles: stylesRef.current,
        settings: {
          ...settings(),
          hideLabelsOnMove: crowded,
          enableNodeDrag: onMoveRef.current !== undefined,
          setNodeDragPosition: (id: string, { x, y }: Place) => {
            if (!renderer.current || !graph.hasNode(id)) return;
            Object.assign(graph.getNodeAttributes(id), { x, y });
            drawMoved(renderer.current, graph, [id], drawnRef.current);
          },
          getDraggedNodes: (id: string) => {
            const { selectedIds } = store.getState();
            if (selectedIds.length > 1 && selectedIds.includes(id)) {
              return selectedIds.filter((each) => graph.hasNode(each));
            }
            return [id];
          },
        },
      };
      renderer.current = new Sigma(graph as never, container.current, options as never);
      setReady(true);
    }
  }, [scene, graph, fontReady, due, held, store]);

  useEffect(
    () => () => {
      renderer.current?.kill();
      renderer.current = null;
    },
    [],
  );

  // sigma hears only the window's resize; a panel also changes size by itself. A draw measures the
  // container again. A hidden panel has no size, and sigma throws on that.
  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun when sigma starts, to watch its container
  useEffect(() => {
    const element = container.current;
    if (!ready || !element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const { offsetWidth, offsetHeight } = element;
      const sigma = renderer.current;
      if (!sigma || offsetWidth === 0 || offsetHeight === 0) return;
      // An observer also reports the size it starts with, which sigma has already drawn at.
      const { width, height } = sigma.getDimensions();
      if (width !== offsetWidth || height !== offsetHeight) sigma.scheduleRender();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ready]);

  // As a drag or a pan ends, sigma rebuilds the whole graph to show the labels it hid meanwhile, a
  // fifth of a second on a large case. It does so a moment after the release, if anything moved:
  // told first that nothing did, it leaves the graph alone, and one draw brings the labels back.
  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun when sigma starts, to watch its pointer
  useEffect(() => {
    if (!ready) return;
    let timer = 0;
    const release = () => {
      const captor = renderer.current?.getMouseCaptor();
      if (!captor || captor.draggedEvents === 0) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        captor.draggedEvents = 0;
        renderer.current?.scheduleRender();
      }, 0);
    };
    window.addEventListener("pointerup", release, { capture: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerup", release, { capture: true });
    };
  }, [ready]);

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
    if (!sigma || paused || installed.current === look) return;
    installed.current = look;
    sigma.setStyles(look as never);
  }, [look, ready, paused]);

  // Flags: every item is read, and sigma hears only of those whose flags changed.
  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun when sigma starts and when the graph changes
  useEffect(() => {
    const sigma = renderer.current;
    if (!sigma || paused || !nodeFlags) return;
    if (nodeFlags.none && known.current.nodes.size === 0) return;
    return markItems<N>(
      (callback) => {
        for (const node of scene?.nodes ?? []) callback(node.id, node);
      },
      nodeFlags,
      known.current.nodes,
      (ids, state) => sigma.setNodesState(ids, state as never),
    );
  }, [nodeFlags, ready, paused, drawn]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun when sigma starts and when the graph changes
  useEffect(() => {
    const sigma = renderer.current;
    if (!sigma || paused || !edgeFlags) return;
    if (edgeFlags.none && known.current.edges.size === 0) return;
    return markItems<E>(
      (callback) => {
        for (const edge of scene?.edges ?? []) callback(edge.id, edge);
      },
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
    let pressed: Place | undefined;
    const press = ({ event }: { event: Place }) => {
      pressed = { x: event.x, y: event.y };
    };
    const isClick = ({ x, y }: Place) =>
      !pressed || Math.hypot(x - pressed.x, y - pressed.y) <= CLICK_TRAVEL;
    const click = ({
      node,
      event,
    }: {
      node: string;
      event: Place & { original: MouseEvent | TouchEvent };
    }) => {
      if (isClick(event)) store.getState().select([node], selectMode(event.original));
    };
    const clear = ({ event }: { event: Place }) => {
      if (isClick(event)) store.getState().clearSelection();
    };
    const enter = ({ node, event }: { node: string; event: { x: number; y: number } }) => {
      store.getState().hover(node);
      setTip({ id: node, x: event.x, y: event.y });
    };
    const leave = () => {
      store.getState().hover(null);
      setTip(null);
    };
    const placeOf = (id: string): Place | undefined => {
      if (!graph.hasNode(id)) return undefined;
      const { x, y } = graph.getNodeAttributes(id);
      return { x, y };
    };
    /** Tells the view every place that changed since it was last told. */
    const tell = (ids: readonly string[]) => {
      const told = pullRef.current?.told;
      const places: Record<string, Place> = {};
      for (const id of new Set([...ids, ...(told?.keys() ?? [])])) {
        const at = placeOf(id);
        const last = told?.get(id);
        if (!at || (last && last.x === at.x && last.y === at.y)) continue;
        places[id] = at;
        told?.set(id, at);
      }
      if (Object.keys(places).length > 0) onMoveRef.current?.(places);
    };
    const stop = () => {
      if (pullRef.current) cancelAnimationFrame(pullRef.current.frame);
      pullRef.current = undefined;
    };
    let dragging = false;
    const run = () => {
      const now = pullRef.current;
      if (!now || now.frame !== 0) return;
      now.frame = requestAnimationFrame(() => {
        now.frame = 0;
        if (pullRef.current !== now) return;
        const moving = now.pull.step(placeOf);
        const moved = writePlaces(graph, now.pull);
        // Drawing most of a large case takes longer than a frame, and frames that wait for one
        // another lag behind the pointer: what follows is drawn every third frame, the dragged
        // node itself at each.
        if (moving && isMost(graph, moved) && graph.order > SMALL && now.owed < 2) now.owed += 1;
        else if (now.owed > 0) {
          now.owed = 0;
          placesChanged(graph);
        } else drawMoved(sigma, graph, moved, drawnRef.current);
        if (moving) run();
        else if (!dragging) {
          tell([]);
          stop();
        }
      });
    };
    const lifted = ({ allDraggedNodes }: { allDraggedNodes: string[] }) => {
      setTip(null);
      // Another drag before the last one settled: that one stays as it is now.
      tell([]);
      stop();
      dragging = true;
      const links = (sceneRef.current?.edges ?? []).flatMap((edge) => {
        const pulls = pullsRef.current ? pullsRef.current(edge) : "home";
        return pulls ? [{ from: edge.from, to: edge.to, home: pulls === "home" }] : [];
      });
      const nodes = (sceneRef.current?.nodes ?? []).map(({ id }) => id);
      const pull = createPull(allDraggedNodes, nodes, placeOf, links);
      const told = new Map([...pull.places].map(([id, { x, y }]) => [id, { x, y }]));
      pullRef.current = { pull, told, frame: 0, owed: 0 };
    };
    const dropped = ({ allDraggedNodes }: { allDraggedNodes: string[] }) => {
      dragging = false;
      const now = pullRef.current;
      if (now && prefersReducedMotion()) {
        now.pull.settle(placeOf);
        drawMoved(sigma, graph, writePlaces(graph, now.pull), drawnRef.current);
        tell(allDraggedNodes);
        stop();
        return;
      }
      tell(allDraggedNodes);
      run();
    };
    const dragged = () => {
      if (!prefersReducedMotion()) run();
    };
    const drew = () => {
      drawnRef.current = true;
      onDrawRef.current?.(sigma, graph);
    };
    sigma.on("afterRender", drew);
    // sigma drew once as it was made, before this could listen.
    onDrawRef.current?.(sigma, graph);
    sigma.on("nodeDragStart", lifted as never);
    sigma.on("nodeDrag", dragged);
    sigma.on("nodeDragEnd", dropped as never);
    sigma.on("downNode", press as never);
    sigma.on("downStage", press as never);
    sigma.on("clickNode", click as never);
    sigma.on("clickStage", clear as never);
    sigma.on("enterNode", enter as never);
    sigma.on("leaveNode", leave);
    return () => {
      stop();
      sigma.off("afterRender", drew);
      sigma.off("nodeDragStart", lifted as never);
      sigma.off("nodeDrag", dragged);
      sigma.off("nodeDragEnd", dropped as never);
      sigma.off("downNode", press as never);
      sigma.off("downStage", press as never);
      sigma.off("clickNode", click as never);
      sigma.off("clickStage", clear as never);
      sigma.off("enterNode", enter as never);
      sigma.off("leaveNode", leave);
    };
  }, [ready, store, graph]);

  const camera = useMemo(() => {
    const actions = cameraActions({
      getCamera: () => (renderer.current as Sigma).getCamera(),
      getGraph: () => ({
        hasNode: (id) => held.nodes.shows(id),
        getNodeAttributes: (id) => graph.getNodeAttributes(id) as never,
        forEachNode: (each) =>
          graph.forEachNode((id, attributes) => {
            if (held.nodes.shows(id)) each(id, attributes as never);
          }),
      }),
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
  }, [graph, held]);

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
      const shows = (id: string) => held.nodes.shows(id);
      const current = hoveredId && shows(hoveredId) ? hoveredId : null;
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
        if (!held.nodes.shows(id)) return;
        points.set(id, sigma.graphToViewport({ x: attributes.x, y: attributes.y }));
      });
      const start = current ?? selectedIds.find(shows) ?? null;
      const { width, height } = sigma.getDimensions();
      const next = nextNode(points, start, event.key, { x: width / 2, y: height / 2 });
      if (next) {
        store.getState().hover(next);
        const words = describeRef.current(next);
        if (words !== null && spoken.current) spoken.current.textContent = words;
      }
      return true;
    },
    [store, camera, graph, held],
  );

  return { graph, container, renderer, ready, tip, camera, spoken, onKey };
}
