// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type CameraActions,
  type CameraRenderer,
  type CameraView,
  cameraActions,
  cameraKey,
  FIT_MIN_RATIO,
  FOCUS_MIN_RATIO,
  frame,
  ZOOM_FACTOR,
} from "./actions";
import { CameraControls } from "./Camera";

afterEach(cleanup);

const spyActions = (): CameraActions => ({
  zoomIn: vi.fn(),
  zoomOut: vi.fn(),
  fit: vi.fn(),
  focus: vi.fn(),
});

/** A renderer whose framed space is graph space halved, so the conversion is visible. */
function fakeRenderer(nodes: Record<string, { x: number; y: number }>) {
  const state = { x: 0.5, y: 0.5, ratio: 1, angle: 0 };
  const moves: Partial<CameraView>[] = [];
  const renderer: CameraRenderer = {
    getCamera: () => ({
      getState: () => state,
      animate: async (next) => {
        moves.push(next);
        Object.assign(state, next);
      },
      getBoundedRatio: (ratio) => Math.min(10, Math.max(0.01, ratio)),
    }),
    getGraph: () => ({
      hasNode: (id) => id in nodes,
      forEachNode: (each) => {
        for (const [id, point] of Object.entries(nodes)) each(id, point);
      },
      getNodeAttributes: (id) => nodes[id] as Record<string, unknown>,
    }),
    graphToFramedGraph: ({ x, y }) => ({ x: x / 2, y: y / 2 }),
  };
  return { renderer, state, moves };
}

const shows = (view: CameraView, { x, y }: { x: number; y: number }) =>
  Math.abs(x - view.x) <= view.ratio / 2 && Math.abs(y - view.y) <= view.ratio / 2;

describe("frame", () => {
  it("centres on the points and spans the larger side", () => {
    expect(
      frame([
        { x: 0, y: 0 },
        { x: 0.4, y: 0.1 },
      ]),
    ).toEqual({ x: 0.2, y: 0.05, ratio: 0.4 });
  });

  it("never zooms past its least ratio, so one point isn't drawn huge", () => {
    expect(frame([{ x: 0.3, y: 0.3 }])).toEqual({ x: 0.3, y: 0.3, ratio: FIT_MIN_RATIO });
    expect(frame([{ x: 0.3, y: 0.3 }], 0.5)?.ratio).toBe(0.5);
  });

  it("skips points without a position, and gives null when nothing is left", () => {
    expect(frame([])).toBeNull();
    expect(frame([{ x: Number.NaN, y: 1 }])).toBeNull();
  });
});

describe("cameraActions", () => {
  const nodes = { a: { x: -1, y: 0 }, b: { x: 1, y: 0.5 }, c: { x: 0.2, y: -2 } };

  it("fit frames all nodes", () => {
    const { renderer, state } = fakeRenderer(nodes);
    cameraActions(renderer).fit();
    for (const point of Object.values(nodes)) {
      expect(shows(state, renderer.graphToFramedGraph(point))).toBe(true);
    }
  });

  it("focus frames the given nodes and ignores ids it doesn't draw", () => {
    const { renderer, state } = fakeRenderer(nodes);
    cameraActions(renderer).focus(["a", "b", "gone"]);
    expect(state).toMatchObject({ x: 0, y: 0.125, ratio: 1 });
    cameraActions(renderer).focus(["b"]);
    expect(state).toMatchObject({ x: 0.5, y: 0.25, ratio: FOCUS_MIN_RATIO });
  });

  it("focus on nothing drawn leaves the camera alone", () => {
    const { renderer, moves } = fakeRenderer(nodes);
    cameraActions(renderer).focus(["gone"]);
    expect(moves).toEqual([]);
  });

  it("zooms by a step, held to the camera's bounds, without moving the centre", () => {
    const { renderer, state, moves } = fakeRenderer(nodes);
    const actions = cameraActions(renderer);
    actions.zoomIn();
    expect(state.ratio).toBeCloseTo(1 / ZOOM_FACTOR);
    actions.zoomOut();
    expect(state.ratio).toBeCloseTo(1);
    expect(moves.every((move) => !("x" in move) && !("y" in move))).toBe(true);
    for (let i = 0; i < 20; i++) actions.zoomOut();
    expect(state.ratio).toBe(10);
  });

  it("moves instantly under reduced motion", () => {
    const { renderer } = fakeRenderer(nodes);
    const camera = renderer.getCamera();
    const animate = vi.spyOn(camera, "animate");
    renderer.getCamera = () => camera;
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce") }));
    cameraActions(renderer).fit();
    expect(animate.mock.calls[0]?.[1]).toEqual({ duration: 0 });
    vi.unstubAllGlobals();
  });
});

describe("cameraKey", () => {
  const press = (key: string, selection: string[] = [], modifiers = {}) => {
    const actions = spyActions();
    const handled = cameraKey(
      { key, ctrlKey: false, metaKey: false, altKey: false, ...modifiers },
      actions,
      selection,
    );
    return { actions, handled };
  };

  it("maps +, =, -, F and . to the camera", () => {
    expect(press("+").actions.zoomIn).toHaveBeenCalled();
    expect(press("=").actions.zoomIn).toHaveBeenCalled();
    expect(press("-").actions.zoomOut).toHaveBeenCalled();
    expect(press("f").actions.fit).toHaveBeenCalled();
    expect(press("F").actions.fit).toHaveBeenCalled();
    expect(press(".", ["a"]).actions.focus).toHaveBeenCalledWith(["a"]);
  });

  it("leaves other keys, modified keys and focus without a selection alone", () => {
    expect(press("x").handled).toBe(false);
    expect(press("f", [], { ctrlKey: true }).handled).toBe(false);
    expect(press("+", [], { metaKey: true }).handled).toBe(false);
    expect(press(".").handled).toBe(false);
  });
});

describe("CameraControls", () => {
  it("is one toolbar, named Camera, with one Tab stop", () => {
    render(<CameraControls actions={spyActions()} selection={[]} />);
    const toolbar = screen.getByRole("toolbar", { name: "Camera" });
    const buttons = [...toolbar.querySelectorAll("button")];
    expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual([
      "Zoom in",
      "Zoom out",
      "Fit to view",
      "Focus the selection",
    ]);
    expect(buttons.filter((button) => button.tabIndex === 0)).toHaveLength(1);
  });

  it("arrow keys move between the buttons", () => {
    render(<CameraControls actions={spyActions()} selection={[]} />);
    const zoomIn = screen.getByRole("button", { name: "Zoom in" });
    zoomIn.focus();
    fireEvent.keyDown(zoomIn, { key: "ArrowRight" });
    expect(screen.getByRole("button", { name: "Zoom out" })).toHaveFocus();
  });

  it("each button calls its action", () => {
    const actions = spyActions();
    render(<CameraControls actions={actions} selection={["w1", "w2"]} />);
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    fireEvent.click(screen.getByRole("button", { name: "Fit to view" }));
    fireEvent.click(screen.getByRole("button", { name: "Focus the selection" }));
    expect(actions.zoomIn).toHaveBeenCalledOnce();
    expect(actions.zoomOut).toHaveBeenCalledOnce();
    expect(actions.fit).toHaveBeenCalledOnce();
    expect(actions.focus).toHaveBeenCalledWith(["w1", "w2"]);
  });

  it("Focus is unavailable without a selection", () => {
    const actions = spyActions();
    render(<CameraControls actions={actions} selection={[]} />);
    const focus = screen.getByRole("button", { name: "Focus the selection" });
    expect(focus).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(focus);
    expect(actions.focus).not.toHaveBeenCalled();
  });

  it("takes a className", () => {
    render(<CameraControls actions={spyActions()} selection={[]} className="corner" />);
    expect(screen.getByRole("toolbar")).toHaveClass("corner");
  });
});
