import type { SigmaSkin } from "@burn/themes";
import {
  type KeyboardEvent,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { type CameraActions, cameraKey, ZOOM_FACTOR } from "../../parts/Camera";
import {
  nextNode,
  prefersReducedMotion,
  type ScreenPoint,
  selectMode,
} from "../../parts/SigmaStage";
import type { SelectionStore } from "../../store/selection";
import { createLinkCanvas, type LinkCanvas } from "./links";
import {
  bundleMix,
  type Camera,
  crowdLabel,
  DETAIL_K,
  drawFlow,
  drawMap,
  flowStep,
  hitTest,
  type MapState,
  SHORT,
  type Spark,
} from "./renderer";
import { type Scene, type SceneGroup, shiftScene } from "./scene";

/**
 * BW-06-28: the case map's canvas (ADR-044): one element, one camera, and a frame only when
 * something changed. The view says what to draw; this owns when, the pointer, the wheel and the
 * keyboard cursor, as the shared sigma stage does for the graph.
 */
export interface CaseCanvasOptions {
  scene: Scene | null;
  /** Everything the renderer reads but the camera, the motion and the capsule under the cursor. */
  look: Pick<MapState, "layers" | "focus" | "selected" | "hovered" | "cursor" | "window" | "flow">;
  skin: SigmaSkin;
  store: SelectionStore;
  /** What the screen reader hears when the keyboard cursor lands on a wallet. */
  describe: (id: string) => string | null;
  /** Behind another tab: nothing is drawn until it shows. */
  paused: boolean;
  /** The analyst dragged these wallets this far, in the scene's units; told once, as the drag ends. */
  move: (ids: readonly string[], dx: number, dy: number) => void;
}

export interface CaseCanvas {
  container: RefObject<HTMLDivElement | null>;
  canvas: RefObject<HTMLCanvasElement | null>;
  /** Under it, the links (`links.ts`). */
  linkCanvas: RefObject<HTMLCanvasElement | null>;
  /** Between the two, the dots along a picked path: over their links, under wallets and names. */
  flowCanvas: RefObject<HTMLCanvasElement | null>;
  /** What is under the pointer and where, for the tooltip: a wallet, or a capsule. */
  tip: { id: string; group: SceneGroup | null; x: number; y: number } | null;
  camera: CameraActions;
  spoken: RefObject<HTMLSpanElement | null>;
  /** Sends sparks from the next frame on, each once. */
  spark: (sparks: readonly Spark[]) => void;
  /** The canvas's keys. Returns whether it handled the key. */
  onKey: (event: KeyboardEvent<HTMLElement>) => boolean;
}

/** Room round a fitted map, in pixels: the toolbar and column heads above, names below and beside. */
const PAD = { top: 88, right: 56, bottom: 40, left: 56 };
/** A short panel shows no column heads. */
const PAD_SHORT = { top: 56, right: 48, bottom: 48, left: 48 };
const CLOSEST = 6;
/** A fit or a focus zooms in no further than this, so one wallet isn't drawn huge. */
const FIT_CLOSEST = 1.6;
/** The camera covers most of the way to where it is going in this long. */
const GLIDE_MS = 70;
/** A pointer that moved less than this was a click. */
const DRAG_PX = 4;
/** Sparks in flight at once: the oldest give way (BW-06-25). */
const SPARKS_LIVE = 480;
/** The dots on a path just picked out run this long, then rest: a still map paints nothing. */
const FLOW_MS = 4_000;

export function useCaseCanvas({
  scene,
  look,
  skin,
  store,
  describe,
  paused,
  move,
}: CaseCanvasOptions): CaseCanvas {
  const container = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const linkCanvas = useRef<HTMLCanvasElement>(null);
  const flowCanvas = useRef<HTMLCanvasElement>(null);
  const links = useRef<LinkCanvas | null>(null);
  const spoken = useRef<HTMLSpanElement>(null);
  const [tip, setTip] = useState<CaseCanvas["tip"]>(null);
  const [hoveredGroup, setHoveredGroup] = useState<string | null>(null);

  // What a frame reads. Refs, so a frame never waits for React and React never waits for a frame.
  const latest = useRef({ scene, look, skin, paused, hoveredGroup, describe, move });
  latest.current = { scene, look, skin, paused, hoveredGroup, describe, move };
  const camera = useRef<Camera>({ x: 0, y: 0, k: 1 });
  /** Where the camera is going; null at rest. */
  const goal = useRef<Camera | null>(null);
  const sparks = useRef<Spark[]>([]);
  const flowUntil = useRef(0);
  /** How far the dots have run, and whether any are on their canvas. */
  const travel = useRef(0);
  const flowShown = useRef(false);
  /** Something but the dots changed since the map was last drawn. */
  const stale = useRef(true);
  const size = useRef({ width: 0, height: 0 });
  /** The analyst has moved the camera: a resize keeps the view instead of fitting again. */
  const moved = useRef(false);
  const fitted = useRef(false);
  const frame = useRef(0);
  const last = useRef(0);

  const render = useCallback((now: number) => {
    frame.current = 0;
    const { scene, look, skin, paused, hoveredGroup } = latest.current;
    const element = canvas.current;
    const context = element?.getContext("2d");
    const { width, height } = size.current;
    if (!element || !context || !scene || paused || width === 0 || height === 0) return;
    const ratio = window.devicePixelRatio || 1;
    const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (element.width !== w || element.height !== h) {
      element.width = w;
      element.height = h;
      stale.current = true;
      if (flowCanvas.current) {
        flowCanvas.current.width = w;
        flowCanvas.current.height = h;
      }
      for (const each of [element, linkCanvas.current, flowCanvas.current]) {
        if (!each) continue;
        each.style.width = `${width}px`;
        each.style.height = `${height}px`;
      }
    }
    const at = camera.current;
    const to = goal.current;
    if (to) {
      stale.current = true;
      // Zoom eases evenly at every scale, and the pan follows it so the point being zoomed to
      // stays put on screen.
      const share = 1 - Math.exp(-Math.min(50, Math.max(0, now - last.current)) / GLIDE_MS);
      const k = at.k * (to.k / at.k) ** share;
      const part = Math.abs(to.k - at.k) > 1e-6 ? (k - at.k) / (to.k - at.k) : share;
      const next = { k, x: at.x + (to.x - at.x) * part, y: at.y + (to.y - at.y) * part };
      const there =
        Math.abs(to.k / k - 1) < 0.001 && Math.hypot(to.x - next.x, to.y - next.y) < 0.4;
      camera.current = there ? to : next;
      if (there) goal.current = null;
    }
    const flowing = look.flow.length > 0 && now < flowUntil.current;
    if (flowing) travel.current += flowStep(now - last.current, camera.current.k);
    last.current = now;
    const state: MapState = {
      ...look,
      flow: flowing ? look.flow : [],
      travel: travel.current,
      hoveredGroup,
      camera: camera.current,
      sparks: sparks.current,
      now,
    };
    // Without WebGL the links are on the top canvas, and would hide the dots: they go on it too.
    const dots = links.current?.ready ? flowCanvas.current?.getContext("2d") : null;
    if (stale.current || (!dots && (flowing || flowShown.current))) {
      stale.current = drawMap(context, ratio, scene, state, skin, links.current);
      sparks.current = state.sparks;
    }
    if (dots && (flowing || flowShown.current)) {
      dots.setTransform(1, 0, 0, 1, 0, 0);
      dots.clearRect(0, 0, w, h);
      drawFlow(dots, ratio, scene, state, skin);
    } else if (flowing) drawFlow(context, ratio, scene, state, skin);
    // One more frame after the last dots, to clear them.
    flowShown.current = flowing;
    if (stale.current || goal.current || flowing) frame.current = requestAnimationFrame(render);
  }, []);
  const invalidate = useCallback(() => {
    stale.current = true;
    if (frame.current) return;
    last.current = performance.now();
    frame.current = requestAnimationFrame(render);
  }, [render]);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    [],
  );
  useEffect(() => {
    if (!linkCanvas.current) return;
    links.current = createLinkCanvas(linkCanvas.current, invalidate);
    return () => {
      links.current?.kill();
      links.current = null;
    };
  }, [invalidate]);
  // Anything the look, the skin or the scene holds that changed is one redraw.
  // biome-ignore lint/correctness/useExhaustiveDependencies: these are what a frame reads through `latest`
  useEffect(invalidate, [invalidate, scene, look, skin, paused, hoveredGroup]);
  // A canvas draws in a fallback font until the label's own has loaded, and nothing tells it when.
  const { font, size: fontSize, weight } = skin.label;
  useEffect(() => {
    let live = true;
    const loading = document.fonts?.load(`${weight} ${fontSize}px ${font}`);
    loading?.then(
      () => live && invalidate(),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [font, fontSize, weight, invalidate]);
  useEffect(() => {
    if (look.flow.length > 0 && !prefersReducedMotion()) {
      travel.current = 0;
      flowUntil.current = performance.now() + FLOW_MS;
      invalidate();
    }
  }, [look.flow, invalidate]);

  // ── Camera ──
  /** The furthest out: half the fit, however large the case. */
  const furthest = useCallback(() => {
    const { scene } = latest.current;
    if (!scene) return 0.05;
    const { x0, y0, x1, y1 } = scene.bounds;
    const { width, height } = size.current;
    return Math.min(0.2, (width / (x1 - x0 + 1)) * 0.4, (height / (y1 - y0 + 1)) * 0.4);
  }, []);
  const go = useCallback(
    (to: Camera, glide = true) => {
      if (glide && !prefersReducedMotion()) goal.current = to;
      else {
        goal.current = null;
        camera.current = to;
      }
      invalidate();
    },
    [invalidate],
  );
  /** Zooms by `by` about a point of the screen, from where the camera is going. */
  const zoomAbout = useCallback(
    (by: number, px: number, py: number, glide = true) => {
      const from = goal.current ?? camera.current;
      const k = Math.min(CLOSEST, Math.max(furthest(), from.k * by));
      moved.current = true;
      go({ k, x: px - ((px - from.x) / from.k) * k, y: py - ((py - from.y) / from.k) * k }, glide);
    },
    [furthest, go],
  );
  type Box = { x0: number; y0: number; x1: number; y1: number };
  /** The camera that frames a box, between `least` and `most` close. */
  const framing = useCallback((box: Box, most: number, least = 0): Camera => {
    const { width, height } = size.current;
    const pad = height < SHORT ? PAD_SHORT : PAD;
    const room = {
      x: pad.left,
      y: pad.top,
      w: Math.max(40, width - pad.left - pad.right),
      h: Math.max(40, height - pad.top - pad.bottom),
    };
    const k = Math.max(
      least,
      Math.min(most, room.w / Math.max(1, box.x1 - box.x0), room.h / Math.max(1, box.y1 - box.y0)),
    );
    return {
      k,
      x: room.x + room.w / 2 - ((box.x0 + box.x1) / 2) * k,
      y: room.y + room.h / 2 - ((box.y0 + box.y1) / 2) * k,
    };
  }, []);
  const actions = useMemo((): CameraActions => {
    const middle = () => [size.current.width / 2, size.current.height / 2] as const;
    return {
      zoomIn: () => zoomAbout(ZOOM_FACTOR, ...middle()),
      zoomOut: () => zoomAbout(1 / ZOOM_FACTOR, ...middle()),
      fit() {
        const { scene } = latest.current;
        if (!scene) return;
        moved.current = false;
        go(framing(scene.bounds, FIT_CLOSEST));
      },
      focus(ids) {
        const { scene } = latest.current;
        const nodes = ids.flatMap((id) => scene?.node.get(id) ?? []);
        if (nodes.length === 0) return;
        moved.current = true;
        const xs = nodes.map((node) => node.x);
        const ys = nodes.map((node) => node.y);
        const box = {
          x0: Math.min(...xs),
          x1: Math.max(...xs),
          y0: Math.min(...ys),
          y1: Math.max(...ys),
        };
        go(framing(box, FIT_CLOSEST));
      },
    };
  }, [framing, go, zoomAbout]);
  /** Zooms to a capsule until its wallets show one by one. */
  const openGroup = useCallback(
    (group: SceneGroup) => {
      moved.current = true;
      setHoveredGroup(null);
      setTip(null);
      go(framing(group, FIT_CLOSEST, DETAIL_K));
      if (spoken.current) {
        spoken.current.textContent = `Opened ${crowdLabel(group)}. Arrow keys move between them.`;
      }
    },
    [framing, go],
  );

  // The first fit waits for a size and a scene; until the analyst moves the camera, a resize fits
  // again. After that it keeps the view centred.
  const measure = useCallback(() => {
    const element = container.current;
    if (!element) return;
    const { clientWidth: width, clientHeight: height } = element;
    const before = size.current;
    if (width === before.width && height === before.height && fitted.current) return;
    size.current = { width, height };
    const { scene } = latest.current;
    if (width === 0 || height === 0 || !scene || scene.nodes.length === 0) return;
    if (!fitted.current || !moved.current) {
      fitted.current = true;
      go(framing(scene.bounds, FIT_CLOSEST), false);
      return;
    }
    const at = goal.current ?? camera.current;
    go(
      {
        ...at,
        x: at.x + (width - (before.width || width)) / 2,
        y: at.y + (height - (before.height || height)) / 2,
      },
      false,
    );
  }, [framing, go]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a scene that arrives after the size is fitted then
  useEffect(measure, [measure, scene]);
  useEffect(() => {
    const element = container.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [measure]);

  // ── Pointer: a drag moves a wallet or a crowd, or pans from the empty canvas; two fingers zoom; a
  // click selects or opens ──
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const pointers = new Map<string, { x: number; y: number }>();
    let start: { x: number; y: number } | null = null;
    let dragging = false;
    /** What the drag holds, and how far it has gone, in the scene's units. */
    let held: { ids: readonly string[]; dx: number; dy: number } | null = null;
    /** A wallet, every picked wallet when it is one of them, or a whole crowd zoomed out. */
    const grab = (at: { x: number; y: number }) => {
      const { node, group } = under(at);
      if (group) return { ids: group.nodes.map(({ id }) => id), dx: 0, dy: 0 };
      if (!node) return null;
      const { selectedIds } = store.getState();
      return { ids: selectedIds.includes(node.id) ? selectedIds : [node.id], dx: 0, dy: 0 };
    };
    const place = (event: MouseEvent) => {
      const box = element.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    };
    const under = ({ x, y }: { x: number; y: number }) => {
      const { scene } = latest.current;
      return scene ? hitTest(scene, camera.current, x, y) : { node: null, group: null };
    };
    const point = (at: { x: number; y: number } | null) => {
      const { node, group } = at ? under(at) : { node: null, group: null };
      const over = node?.id ?? null;
      if (store.getState().hoveredId !== over) store.getState().hover(over);
      setHoveredGroup(group?.id ?? null);
      const id = node?.id ?? group?.id;
      setTip(id && at ? { id, group, ...at } : null);
      element.dataset.over = id ? "mark" : "";
    };
    const down = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const at = place(event);
      pointers.set(String(event.pointerId), at);
      start = at;
      if (pointers.size > 1) dragging = true;
    };
    const move = (event: PointerEvent) => {
      const at = place(event);
      const id = String(event.pointerId);
      const before = pointers.get(id);
      if (!before) {
        point(at);
        return;
      }
      if (!dragging && start && Math.hypot(at.x - start.x, at.y - start.y) < DRAG_PX) return;
      if (!dragging) {
        dragging = true;
        held = start ? grab(start) : null;
        element.setPointerCapture?.(event.pointerId);
        element.dataset.dragging = "";
        setTip(null);
      }
      const other = [...pointers].find(([each]) => each !== id)?.[1];
      pointers.set(id, at);
      moved.current = true;
      const from = goal.current ?? camera.current;
      if (held && !other) {
        const dx = (at.x - before.x) / camera.current.k;
        const dy = (at.y - before.y) / camera.current.k;
        held.dx += dx;
        held.dy += dy;
        if (latest.current.scene) shiftScene(latest.current.scene, held.ids, dx, dy);
        invalidate();
        return;
      }
      if (other) {
        const was = Math.hypot(before.x - other.x, before.y - other.y);
        const is = Math.hypot(at.x - other.x, at.y - other.y);
        if (was > 0) zoomAbout(is / was, (at.x + other.x) / 2, (at.y + other.y) / 2, false);
        const now = camera.current;
        go({ ...now, x: now.x + (at.x - before.x) / 2, y: now.y + (at.y - before.y) / 2 }, false);
        return;
      }
      go({ ...from, x: from.x + at.x - before.x, y: from.y + at.y - before.y }, false);
    };
    const up = (event: PointerEvent) => {
      if (!pointers.delete(String(event.pointerId))) return;
      if (pointers.size > 0) return;
      if (held) latest.current.move(held.ids, held.dx, held.dy);
      held = null;
      const click = !dragging && event.type === "pointerup";
      dragging = false;
      start = null;
      delete element.dataset.dragging;
      if (!click) return;
      const { node, group } = under(place(event));
      if (node) store.getState().select([node.id], selectMode(event));
      else if (group) openGroup(group);
      else store.getState().clearSelection();
    };
    const leave = () => {
      if (pointers.size === 0) point(null);
    };
    // Not passive, so zooming doesn't scroll the page.
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const at = place(event);
      // A mouse's notch comes in lines or pages in some browsers.
      const lines = event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? 400 : 1;
      const delta = Math.max(-240, Math.min(240, event.deltaY * lines));
      zoomAbout(Math.exp(-delta * 0.0018), at.x, at.y);
    };
    element.addEventListener("pointerdown", down);
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", up);
    element.addEventListener("pointercancel", up);
    element.addEventListener("pointerleave", leave);
    element.addEventListener("wheel", wheel, { passive: false });
    return () => {
      element.removeEventListener("pointerdown", down);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", up);
      element.removeEventListener("pointercancel", up);
      element.removeEventListener("pointerleave", leave);
      element.removeEventListener("wheel", wheel);
    };
  }, [store, go, zoomAbout, openGroup, invalidate]);

  // ── Keyboard ──
  const onKey = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      const { selectedIds, hoveredId } = store.getState();
      if (cameraKey(event.nativeEvent, actions, selectedIds)) {
        event.preventDefault();
        return true;
      }
      const { scene, hoveredGroup, describe } = latest.current;
      const group = scene?.groups.find((each) => each.id === hoveredGroup) ?? null;
      const current = hoveredId && scene?.node.has(hoveredId) ? hoveredId : null;
      if (event.key === "Enter" && (group || current)) {
        event.preventDefault();
        if (group) openGroup(group);
        else if (current) store.getState().select([current], selectMode(event));
        return true;
      }
      if (event.key === "Escape") {
        if (selectedIds.length === 0) return false;
        event.preventDefault();
        store.getState().clearSelection();
        return true;
      }
      if (!event.key.startsWith("Arrow") || !scene || scene.nodes.length === 0) return false;
      event.preventDefault();
      // The cursor moves between what is drawn: a capsule is one stop until it's opened.
      const at = goal.current ?? camera.current;
      const bundled = bundleMix(at.k) > 0.5;
      const points = new Map<string, ScreenPoint>();
      for (const { id, x, y, group } of scene.nodes) {
        if (!bundled || !group.crowd) points.set(id, { x: x * at.k + at.x, y: y * at.k + at.y });
      }
      const groups = new Map(
        bundled ? scene.groups.filter(({ crowd }) => crowd).map((each) => [each.id, each]) : [],
      );
      for (const { id, x, y } of groups.values()) {
        points.set(id, { x: x * at.k + at.x, y: y * at.k + at.y });
      }
      const inside = (id: string | null | undefined) => {
        if (!id) return null;
        const home = scene.node.get(id)?.group;
        return home && groups.has(home.id) ? home.id : points.has(id) ? id : null;
      };
      const from = group && groups.has(group.id) ? group.id : inside(current);
      const start = from ?? inside(selectedIds.find((id) => scene.node.has(id)));
      const { width, height } = size.current;
      const next = nextNode(points, start, event.key, { x: width / 2, y: height / 2 });
      if (!next) return true;
      const capsule = groups.get(next) ?? null;
      setHoveredGroup(capsule?.id ?? null);
      store.getState().hover(capsule ? null : next);
      // The canvas follows a cursor that would leave it.
      const to = points.get(next) as ScreenPoint;
      const [mx, my] = [Math.min(60, width / 4), Math.min(60, height / 4)];
      const dx = Math.max(0, mx - to.x) - Math.max(0, to.x - (width - mx));
      const dy = Math.max(0, my - to.y) - Math.max(0, to.y - (height - my));
      if (dx !== 0 || dy !== 0) {
        moved.current = true;
        go({ ...at, x: at.x + dx, y: at.y + dy });
      }
      const words = capsule ? `${crowdLabel(capsule)}. Enter opens it.` : describe(next);
      if (words !== null && spoken.current) spoken.current.textContent = words;
      return true;
    },
    [store, actions, openGroup, go],
  );

  const spark = useCallback(
    (made: readonly Spark[]) => {
      if (made.length === 0) return;
      const all = [...sparks.current, ...made];
      sparks.current = all.slice(Math.max(0, all.length - SPARKS_LIVE));
      invalidate();
    },
    [invalidate],
  );

  return { container, canvas, linkCanvas, flowCanvas, tip, camera: actions, spoken, spark, onKey };
}
