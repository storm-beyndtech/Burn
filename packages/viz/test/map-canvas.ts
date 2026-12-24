import { act, fireEvent } from "@testing-library/react";
import type { drawFlow, drawMap, MapState } from "../src/views/OperationMap/renderer";
import type { Scene } from "../src/views/OperationMap/scene";

/**
 * jsdom has no canvas and no layout: these give the case map a panel size and a context, and keep
 * what it asks the renderer to draw, so a test reads the picture's inputs. What the renderer does
 * with them is renderer.test.ts's.
 *
 *   const frames = vi.hoisted(() => [] as Frame[]);
 *   vi.mock("<path>/renderer", async (original) => recordFrames(await original(), frames));
 */
export interface Frame {
  scene: Scene;
  state: MapState;
  skin: Parameters<typeof drawMap>[4];
}

/** What a frame of the dots along a picked path was asked for, and on which canvas. */
export interface FlowFrame {
  canvas: HTMLCanvasElement;
  state: Parameters<typeof drawFlow>[3];
}

export function recordFrames<M extends object>(
  original: M,
  frames: Frame[],
  flows: FlowFrame[] = [],
): M {
  const draw: typeof drawMap = (_context, _ratio, scene, state, skin) => {
    frames.push({ scene, state: { ...state, sparks: [...state.sparks] }, skin });
    return false;
  };
  const flow: typeof drawFlow = ({ canvas }, _ratio, _scene, state) => {
    flows.push({ canvas, state: { ...state } });
  };
  return { ...original, drawMap: draw, drawFlow: flow };
}

export const PANEL = { width: 1000, height: 700 };

/** Every element measures as a panel, and every canvas has a 2D context to be drawn with. */
export function givePanels() {
  for (const [name, size] of [
    ["clientWidth", PANEL.width],
    ["clientHeight", PANEL.height],
  ] as const) {
    Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get: () => size });
  }
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string) {
    return kind === "2d" ? { canvas: this, setTransform() {}, clearRect() {} } : null;
  } as never;
}

/** A pointer event jsdom can carry: it has no PointerEvent, so the id and button ride a mouse one. */
function point(stage: HTMLElement, type: string, x: number, y: number, keys: MouseEventInit = {}) {
  const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0, ...keys });
  Object.defineProperty(event, "pointerId", { value: 1 });
  fireEvent(stage, event);
}
/** Where a wallet is on screen in a frame. */
export function onScreen({ scene, state }: Frame, id: string) {
  const node = scene.node.get(id);
  if (!node) throw new Error(`the map draws no ${id}`);
  const { x, y, k } = state.camera;
  return { x: node.x * k + x, y: node.y * k + y };
}
/** These return nothing: a caller's own `act` would take a returned one for a promise to wait on. */
export function pointAt(stage: HTMLElement, at: { x: number; y: number }) {
  act(() => point(stage, "pointermove", at.x, at.y));
}
export function clickAt(
  stage: HTMLElement,
  at: { x: number; y: number },
  keys: MouseEventInit = {},
) {
  act(() => {
    point(stage, "pointerdown", at.x, at.y, keys);
    point(stage, "pointerup", at.x, at.y, keys);
  });
}
export function dragBy(stage: HTMLElement, from: { x: number; y: number }, dx: number, dy: number) {
  act(() => {
    point(stage, "pointerdown", from.x, from.y);
    point(stage, "pointermove", from.x + dx, from.y + dy);
    point(stage, "pointerup", from.x + dx, from.y + dy);
  });
}
export function leave(stage: HTMLElement) {
  act(() => point(stage, "pointerleave", -1, -1));
}
