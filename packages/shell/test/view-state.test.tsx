import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  createViewStateStore,
  useScrollMemory,
  useViewState,
  type ViewStateStore,
} from "../src/layout/view-state";

afterEach(cleanup);

/** A list-like view (Explorer, Search, Entities): a scrolled body and expanded rows. */
function ListView({ stateKey, store }: { stateKey: string; store: ViewStateStore }) {
  const scroller = useScrollMemory<HTMLDivElement>(stateKey, store);
  const [expanded, setExpanded] = useViewState<string[]>(`${stateKey}/expanded`, [], store);
  return (
    <div ref={scroller} data-testid="scroller">
      <button type="button" onClick={() => setExpanded((rows) => [...rows, "WAL-001"])}>
        expand
      </button>
      <output data-testid="expanded">{expanded.join(",")}</output>
    </div>
  );
}

interface Camera {
  x: number;
  y: number;
  ratio: number;
}
interface Filters {
  nodeKinds: string[];
  minConfidence: number;
  timeWindow: [number, number] | null;
}

/** A canvas view (graph, map): a camera and filters, no scrolling body. */
function CanvasView({ stateKey, store }: { stateKey: string; store: ViewStateStore }) {
  const [camera, setCamera] = useViewState<Camera>(
    `${stateKey}/camera`,
    { x: 0.5, y: 0.5, ratio: 1 },
    store,
  );
  const [filters, setFilters] = useViewState<Filters>(
    `${stateKey}/filters`,
    { nodeKinds: [], minConfidence: 0, timeWindow: null },
    store,
  );
  return (
    <div>
      <button type="button" onClick={() => setCamera({ x: 0.125, y: 0.875, ratio: 0.3333 })}>
        pan
      </button>
      <button
        type="button"
        onClick={() =>
          setFilters({
            nodeKinds: ["wallet"],
            minConfidence: 0.6,
            timeWindow: [1_700_000_000, 1_700_086_400],
          })
        }
      >
        filter
      </button>
      <output data-testid="camera">{JSON.stringify(camera)}</output>
      <output data-testid="filters">{JSON.stringify(filters)}</output>
    </div>
  );
}

const read = (id: string) => screen.getByTestId(id).textContent;

describe("view state", () => {
  it("restores a list view's scroll and expanded rows after hide → show and a move to another group", () => {
    const store = createViewStateStore();
    const first = render(<ListView stateKey="explorer" store={store} />);
    const scroller = screen.getByTestId("scroller");
    scroller.scrollTop = 420;
    scroller.scrollLeft = 12;
    fireEvent.scroll(scroller);
    fireEvent.click(screen.getByText("expand"));
    first.unmount(); // the tab is hidden

    const shown = render(<ListView stateKey="explorer" store={store} />);
    expect(screen.getByTestId("scroller").scrollTop).toBe(420);
    expect(screen.getByTestId("scroller").scrollLeft).toBe(12);
    expect(read("expanded")).toBe("WAL-001");
    shown.unmount();

    // Another group mounts the view in a different container.
    const group = document.body.appendChild(document.createElement("section"));
    render(<ListView stateKey="explorer" store={store} />, { container: group });
    expect(screen.getByTestId("scroller").scrollTop).toBe(420);
    expect(read("expanded")).toBe("WAL-001");
  });

  it("restores a canvas view's camera and filters exactly after hide → show and a move", () => {
    const store = createViewStateStore();
    const first = render(<CanvasView stateKey="graph" store={store} />);
    fireEvent.click(screen.getByText("pan"));
    fireEvent.click(screen.getByText("filter"));
    const camera = read("camera");
    const filters = read("filters");
    first.unmount();

    const shown = render(<CanvasView stateKey="graph" store={store} />);
    expect(read("camera")).toBe(camera);
    expect(read("filters")).toBe(filters);
    shown.unmount();

    const group = document.body.appendChild(document.createElement("section"));
    render(<CanvasView stateKey="graph" store={store} />, { container: group });
    expect(JSON.parse(read("camera") ?? "")).toEqual({ x: 0.125, y: 0.875, ratio: 0.3333 });
    expect(JSON.parse(read("filters") ?? "")).toEqual({
      nodeKinds: ["wallet"],
      minConfidence: 0.6,
      timeWindow: [1_700_000_000, 1_700_086_400],
    });
  });

  it("keeps two views' state apart by stateKey", () => {
    const store = createViewStateStore();
    render(<CanvasView stateKey="graph" store={store} />);
    fireEvent.click(screen.getByText("filter"));
    cleanup();
    render(<CanvasView stateKey="map" store={store} />);
    expect(JSON.parse(read("filters") ?? "")).toEqual({
      nodeKinds: [],
      minConfidence: 0,
      timeWindow: null,
    });
  });

  it("updates every mounted copy when the state changes, and forgets it on clear", () => {
    const store = createViewStateStore();
    render(<CanvasView stateKey="graph" store={store} />);
    act(() => store.set("graph/camera", { x: 1, y: 1, ratio: 2 }));
    expect(JSON.parse(read("camera") ?? "")).toEqual({ x: 1, y: 1, ratio: 2 });
    act(() => store.clear());
    expect(JSON.parse(read("camera") ?? "")).toEqual({ x: 0.5, y: 0.5, ratio: 1 });
  });
});
