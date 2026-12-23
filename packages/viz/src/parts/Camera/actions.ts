import type { Coordinates } from "sigma/types";

/**
 * BW-06-09: what the camera controls do to a sigma renderer, shared by GraphView and OperationMap.
 * Positions are left alone: zoom, fit and focus move only the camera, so the analyst's mental map
 * stays put (09-visualization, Spatial continuity).
 *
 * Sigma frames the graph in a normalised space where the larger side of the graph spans 1, and a
 * camera ratio of 1 shows that span across the viewport. So a set of points is framed by centring
 * the camera on them and setting the ratio to their larger span.
 */
export interface CameraView {
  x: number;
  y: number;
  ratio: number;
}

/** The closest a fit zooms, so one node or a tight cluster isn't drawn huge. */
export const FIT_MIN_RATIO = 0.05;
/** The closest a focus zooms: enough room to see the selection's neighbours. */
export const FOCUS_MIN_RATIO = 0.2;
/** Each zoom step multiplies or divides the ratio by this, as sigma's wheel does. */
export const ZOOM_FACTOR = 1.5;
/** Camera moves take as long as a panel (`--motion-panel`), and none under reduced motion. */
export const CAMERA_MS = 140;

/** The view that frames `points` (in sigma's framed-graph space); null when there are none. */
export function frame(points: Iterable<Coordinates>, minRatio = FIT_MIN_RATIO): CameraView | null {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const { x, y } of points) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  if (minX > maxX) return null;
  return {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
    ratio: Math.max(maxX - minX, maxY - minY, minRatio),
  };
}

/** The slice of a sigma renderer the controls drive; a test hands in a fake. */
export interface CameraRenderer {
  getCamera(): {
    getState(): CameraView & { angle: number };
    animate(state: Partial<CameraView>, options?: { duration?: number }): Promise<void>;
    getBoundedRatio(ratio: number): number;
  };
  getGraph(): {
    hasNode(id: string): boolean;
    forEachNode(each: (id: string, attributes: Record<string, unknown>) => void): void;
    getNodeAttributes(id: string): Record<string, unknown>;
  };
  graphToFramedGraph(point: Coordinates): Coordinates;
}

export interface CameraActions {
  zoomIn(): void;
  zoomOut(): void;
  /** Frames every node. */
  fit(): void;
  /** Frames the given nodes; does nothing when none of them is drawn. */
  focus(ids: readonly string[]): void;
}

const reducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

const position = (attributes: Record<string, unknown>): Coordinates | null =>
  typeof attributes.x === "number" && typeof attributes.y === "number"
    ? { x: attributes.x, y: attributes.y }
    : null;

export function cameraActions(renderer: CameraRenderer): CameraActions {
  const move = (state: Partial<CameraView>) => {
    const camera = renderer.getCamera();
    const next =
      state.ratio === undefined ? state : { ...state, ratio: camera.getBoundedRatio(state.ratio) };
    void camera.animate(next, { duration: reducedMotion() ? 0 : CAMERA_MS });
  };
  const framed = function* (ids: Iterable<string> | null) {
    const graph = renderer.getGraph();
    if (ids === null) {
      const points: Coordinates[] = [];
      graph.forEachNode((_, attributes) => {
        const point = position(attributes);
        if (point) points.push(renderer.graphToFramedGraph(point));
      });
      yield* points;
      return;
    }
    for (const id of ids) {
      if (!graph.hasNode(id)) continue;
      const point = position(graph.getNodeAttributes(id));
      if (point) yield renderer.graphToFramedGraph(point);
    }
  };
  const zoom = (by: number) => move({ ratio: renderer.getCamera().getState().ratio * by });
  return {
    zoomIn: () => zoom(1 / ZOOM_FACTOR),
    zoomOut: () => zoom(ZOOM_FACTOR),
    fit() {
      const view = frame(framed(null));
      if (view) move(view);
    },
    focus(ids) {
      const view = frame(framed(ids), FOCUS_MIN_RATIO);
      if (view) move(view);
    },
  };
}

/**
 * The view's camera keys, as the replay has Fit on F: `+` or `=` zooms in, `-` zooms out, `F`
 * fits, `.` focuses the selection. Returns whether it handled the key. Keys with Ctrl, Cmd or Alt
 * are left to the browser and the command registry.
 */
export function cameraKey(
  event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey">,
  actions: CameraActions,
  selection: readonly string[],
): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  switch (event.key) {
    case "+":
    case "=":
      actions.zoomIn();
      return true;
    case "-":
      actions.zoomOut();
      return true;
    case "f":
    case "F":
      actions.fit();
      return true;
    case ".":
      if (selection.length === 0) return false;
      actions.focus(selection);
      return true;
    default:
      return false;
  }
}
