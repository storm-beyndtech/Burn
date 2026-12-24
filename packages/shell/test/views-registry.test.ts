import { cleanup, render, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeAll, describe, expect, expectTypeOf, it } from "vitest";
import { placeholderViews, Workspace } from "../src/chrome/Workspace";
import { defaultArrangement } from "../src/layout/default-arrangement";
import { createViewsRegistry, type ViewEntry, type ViewProps } from "../src/registries/views";

const View = (_: ViewProps) => null;

const entry = (id: string, extra: Partial<ViewEntry> = {}): ViewEntry => ({
  id,
  title: id,
  icon: "graph",
  component: View,
  defaultPlacement: "centre",
  singleton: true,
  renderer: "always",
  stateKey: id,
  ...extra,
});

describe("views registry", () => {
  it("registers a view with one entry and lists views in registration order", () => {
    const views = createViewsRegistry();
    views.register(entry("map"));
    views.register(entry("graph"));
    expect(views.get("map")?.title).toBe("map");
    expect(views.list().map((view) => view.id)).toEqual(["map", "graph"]);
  });

  it("refuses a second view with the same id", () => {
    const views = createViewsRegistry([entry("map")]);
    expect(() => views.register(entry("map"))).toThrow(/already registered/);
  });

  it("removes a view and tells subscribers about each change", () => {
    const views = createViewsRegistry();
    let calls = 0;
    const unsubscribe = views.subscribe(() => calls++);
    const remove = views.register(entry("map"));
    const before = views.list();
    remove();
    expect(views.get("map")).toBeUndefined();
    expect(views.list()).toEqual([]);
    expect(views.list()).not.toBe(before);
    unsubscribe();
    views.register(entry("graph"));
    expect(calls).toBe(2);
  });

  it("keeps the list stable between changes, as useSyncExternalStore needs", () => {
    const views = createViewsRegistry([entry("map")]);
    expect(views.list()).toBe(views.list());
  });

  it("gives every view of the default arrangement a placeholder entry", () => {
    const ids = placeholderViews(defaultArrangement).map((view) => view.id);
    expect(ids).toEqual([
      "explorer",
      "search",
      "entities",
      "runs",
      "map",
      "wal-001",
      "graph",
      "proof",
      "campaign",
      "waterfall",
      "timeline",
      "inspector",
    ]);
    const placements = placeholderViews(defaultArrangement).map((view) => view.defaultPlacement);
    expect(new Set(placements)).toEqual(new Set(["left", "centre", "below", "right"]));
  });

  it("types the entry shape", () => {
    expectTypeOf<ViewEntry>()
      .toHaveProperty("renderer")
      .toEqualTypeOf<"always" | "onlyWhenVisible">();
    expectTypeOf<ViewEntry["defaultPlacement"]>().toEqualTypeOf<
      "left" | "centre" | "below" | "right"
    >();
    expectTypeOf<ViewEntry["component"]>().parameter(0).toEqualTypeOf<ViewProps>();
    // @ts-expect-error: an entry needs every field of 02-architecture's table
    const partial: ViewEntry = { id: "x", title: "x" };
    expect(partial).toBeDefined();
  });
});

/** What each view was last told about its tab, by panel id. */
const seen = new Map<string, boolean>();
const Recorder = ({ panelId, visible }: ViewProps) => {
  seen.set(panelId, visible);
  return null;
};

describe("views in the Workspace (BW-06-23)", () => {
  beforeAll(() => {
    // jsdom has no ResizeObserver; dockview only needs it to exist.
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  });
  afterEach(cleanup);

  it("tells each view whether its tab is in front", async () => {
    // The centre group stacks map, then graph: map's tab is in front, graph's behind it.
    const views = createViewsRegistry([
      entry("map", { component: Recorder }),
      entry("graph", { component: Recorder }),
    ]);
    render(createElement(Workspace, { views }));
    await waitFor(() => expect(seen.get("map")).toBe(true));
    expect(seen.get("graph")).toBe(false);
  });
});
