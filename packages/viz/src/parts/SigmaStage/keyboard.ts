/** A point on the screen, in pixels from the canvas's top left. */
export interface ScreenPoint {
  x: number;
  y: number;
}

const DIRECTION: Record<string, readonly [number, number]> = {
  ArrowRight: [1, 0],
  ArrowLeft: [-1, 0],
  ArrowDown: [0, 1],
  ArrowUp: [0, -1],
};

/**
 * The node nearest `from` in an arrow key's direction, or null when none lies that way. A node
 * straight ahead beats one off to the side: the score is the distance along the key's direction
 * plus twice the distance across it.
 */
export function nearestInDirection(
  from: ScreenPoint,
  points: Iterable<readonly [string, ScreenPoint]>,
  key: string,
): string | null {
  const direction = DIRECTION[key];
  if (!direction) return null;
  const [dx, dy] = direction;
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
 * Where an arrow key takes the keyboard cursor, as the replay's map has it: from `start` to the
 * nearest node that way, staying put at an edge; with no start, to the node nearest `middle`.
 */
export function nextNode(
  points: ReadonlyMap<string, ScreenPoint>,
  start: string | null,
  key: string,
  middle: ScreenPoint,
): string | null {
  const from = start === null ? undefined : points.get(start);
  if (start === null || !from) {
    let next: string | null = null;
    let best = Number.POSITIVE_INFINITY;
    for (const [id, point] of points) {
      const distance = Math.hypot(point.x - middle.x, point.y - middle.y);
      if (distance < best) {
        best = distance;
        next = id;
      }
    }
    return next;
  }
  const others = [...points].filter(([id]) => id !== start);
  return nearestInDirection(from, others, key) ?? start;
}

/** How a click or Enter changes the selection: Shift adds, Ctrl or Cmd toggles, else replaces. */
export const selectMode = (event: {
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
}): "add" | "toggle" | "replace" =>
  event.shiftKey ? "add" : event.ctrlKey || event.metaKey ? "toggle" : "replace";
