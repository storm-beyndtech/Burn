import { cleanup, render, waitFor } from "@testing-library/react";
import { type DockviewApi, DockviewReact } from "dockview-react";
import { createElement } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createOpenersRegistry, type OpenableItem, openItem } from "../src/registries/openers";

const note = (id: string): OpenableItem => ({ type: "file", id, title: id });
const openers = createOpenersRegistry([
  { canOpen: ({ type, id }) => type === "file" && id.endsWith(".md"), viewerId: "markdown" },
  { canOpen: ({ type }) => type === "file", viewerId: "code" },
]);
const View = () => null;

/** A dock with a map in the centre and an Explorer in the left edge group, which has the focus. */
async function dock(): Promise<DockviewApi> {
  let api: DockviewApi | undefined;
  render(
    createElement(DockviewReact, {
      components: { markdown: View, code: View, view: View },
      onReady: (event) => {
        api = event.api;
      },
    }),
  );
  await waitFor(() => expect(api).toBeDefined());
  const ready = api as DockviewApi;
  ready.addPanel({ id: "map", component: "view" });
  const left = ready.addEdgeGroup("left", { id: "left" });
  ready
    .addPanel({ id: "explorer", component: "view", position: { referenceGroup: left.id } })
    .api.setActive();
  return ready;
}
const ids = (api: DockviewApi) => api.panels.map(({ id }) => id).filter((id) => id.includes(":"));

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
});
afterEach(cleanup);

describe("openers registry", () => {
  it("gives an item the first opener that takes it", () => {
    expect(openers.viewerFor(note("a.md"))).toBe("markdown");
    expect(openers.viewerFor(note("a.csv"))).toBe("code");
    expect(openers.viewerFor({ type: "wallet", id: "w", title: "w" })).toBeUndefined();
  });

  it("takes an opener added later, until it is removed", () => {
    const registry = createOpenersRegistry();
    const wallet = { type: "wallet", id: "w", title: "w" };
    const remove = registry.register({ canOpen: ({ type }) => type === "wallet", viewerId: "w" });
    expect(registry.viewerFor(wallet)).toBe("w");
    remove();
    expect(registry.viewerFor(wallet)).toBeUndefined();
  });
});

describe("openItem", () => {
  it("opens a preview in the centre, though the Explorer has the focus", async () => {
    const api = await dock();
    const panel = openItem(api, openers, note("a.md"));
    expect(panel?.title).toBe("a.md");
    expect(panel?.params).toMatchObject({ preview: true, item: { id: "a.md" } });
    expect(panel?.group).toBe(api.getPanel("map")?.group);
    expect(api.activePanel).toBe(panel);
  });

  it("replaces the preview with the next one, in its place", async () => {
    const api = await dock();
    openItem(api, openers, note("a.md"));
    openItem(api, openers, note("kept.md"), { pin: true });
    openItem(api, openers, note("b.csv"));
    expect(ids(api).sort()).toEqual(["code:file:b.csv", "markdown:file:kept.md"]);
    const group = api.getPanel("map")?.group;
    expect(group?.panels.map(({ id }) => id)).toEqual([
      "map",
      "code:file:b.csv",
      "markdown:file:kept.md",
    ]);
  });

  it("pins on a double click: the preview it already is becomes a tab that stays", async () => {
    const api = await dock();
    const panel = openItem(api, openers, note("a.md"));
    expect(openItem(api, openers, note("a.md"), { pin: true })).toBe(panel);
    expect(panel?.params).toMatchObject({ preview: false, item: { id: "a.md" } });
    openItem(api, openers, note("b.md"));
    expect(ids(api)).toHaveLength(2);
  });

  it("shows the open tab again instead of opening another, and never unpins it", async () => {
    const api = await dock();
    const panel = openItem(api, openers, note("a.md"), { pin: true });
    api.getPanel("map")?.api.setActive();
    expect(openItem(api, openers, note("a.md"))).toBe(panel);
    expect(api.activePanel).toBe(panel);
    expect(panel?.params).toMatchObject({ preview: false });
    expect(ids(api)).toHaveLength(1);
  });

  it("opens nothing for an item no viewer takes", async () => {
    const api = await dock();
    expect(openItem(api, openers, { type: "wallet", id: "w", title: "w" })).toBeUndefined();
    expect(ids(api)).toEqual([]);
  });
});
