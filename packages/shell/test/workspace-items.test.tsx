import "@testing-library/jest-dom/vitest";
import { ThemeProvider } from "@burn/themes";
import { TooltipProvider } from "@burn/ui";
import {
  act,
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createViewsRegistry,
  defaultArrangement,
  Frame,
  type ItemViewer,
  placeholderViews,
  useItems,
} from "../src";

// BW-07-24: an item opened from the Explorer's place, the tab it gets, and the side it came from.

// jsdom has no WebGL, and sigma, which the shell's barrel brings, reads its constants as it loads.
vi.hoisted(() => {
  const constants = new Proxy({}, { get: () => 0 });
  const scope = globalThis as Record<string, unknown>;
  scope.WebGLRenderingContext ??= constants;
  scope.WebGL2RenderingContext ??= constants;
});

/** The width the frame reads, which a test can change. */
let narrow = false;
const listeners = new Set<() => void>();
const resize = (next: boolean) =>
  act(() => {
    narrow = next;
    for (const listener of [...listeners]) listener();
  });

beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({
    get matches() {
      return narrow;
    },
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }));
});
beforeEach(() => {
  narrow = false;
});
afterEach(cleanup);

const file = (id: string) => ({ type: "file", id, title: id.split("/").at(-1) ?? id });

function List() {
  const { open, shown } = useItems();
  return (
    <div data-testid="list" data-shown={shown?.id}>
      {["a.md", "deep/b.csv"].map((id) => (
        <button
          key={id}
          type="button"
          onClick={() => open(file(id))}
          onDoubleClick={() => open(file(id), { pin: true })}
        >
          {id}
        </button>
      ))}
      <button type="button" onClick={() => open({ ...file("a.md"), line: 7 })}>
        line 7
      </button>
    </div>
  );
}

const views = createViewsRegistry(
  placeholderViews(defaultArrangement).map((entry) =>
    entry.id === "explorer" ? { ...entry, component: List } : entry,
  ),
);
const viewers: ItemViewer[] = [
  {
    viewerId: "file",
    canOpen: ({ type }) => type === "file",
    component: ({ item }) => (
      <p data-testid="file">{item.line === undefined ? item.id : `${item.id}:${item.line}`}</p>
    ),
  },
];
const setup = () =>
  render(
    <ThemeProvider>
      <TooltipProvider>
        <Frame views={views} viewers={viewers} />
      </TooltipProvider>
    </ThemeProvider>,
  );
const pick = (name: string) => screen.findByRole("button", { name });
const tabs = () =>
  [...document.querySelectorAll<HTMLElement>(".dv-tab")].map((tab) => tab.textContent?.trim());
const tab = (name: string) =>
  within(
    [...document.querySelectorAll<HTMLElement>(".dv-tab")].find(
      (each) => each.textContent?.trim() === name,
    ) as HTMLElement,
  ).getByTestId("dockview-dv-default-tab");

describe("items in the workspace", () => {
  it("opens a look in the centre, and the next takes its place", async () => {
    setup();
    fireEvent.click(await pick("a.md"));
    expect(await screen.findByTestId("file")).toHaveTextContent("a.md");
    expect(screen.getByTestId("list")).toHaveAttribute("data-shown", "a.md");
    expect(tab("a.md")).toHaveAttribute("data-preview");

    fireEvent.click(await pick("deep/b.csv"));
    await waitFor(() => expect(screen.getByTestId("file")).toHaveTextContent("deep/b.csv"));
    expect(tabs()).toContain("b.csv");
    expect(tabs()).not.toContain("a.md");
    // Its whole path, for two files of one name.
    expect(tab("b.csv")).toHaveAttribute("title", "deep/b.csv");
  });

  it("goes to a line of a file already open, in the same tab", async () => {
    setup();
    fireEvent.click(await pick("a.md"));
    expect(await screen.findByTestId("file")).toHaveTextContent("a.md");
    fireEvent.click(await pick("line 7"));
    await waitFor(() => expect(screen.getByTestId("file")).toHaveTextContent("a.md:7"));
    expect(tabs().filter((name) => name === "a.md")).toHaveLength(1);
  });

  it("keeps one that is opened twice, or whose tab is", async () => {
    setup();
    fireEvent.click(await pick("a.md"));
    fireEvent.doubleClick(await pick("a.md"));
    await waitFor(() => expect(tab("a.md")).not.toHaveAttribute("data-preview"));
    fireEvent.click(await pick("deep/b.csv"));
    await waitFor(() => expect(tabs()).toContain("b.csv"));
    fireEvent.doubleClick(tab("b.csv"));
    await waitFor(() => expect(tab("b.csv")).not.toHaveAttribute("data-preview"));
    expect(tabs()).toContain("a.md");
  });

  it("says nothing is on screen once a view is in front", async () => {
    setup();
    fireEvent.click(await pick("a.md"));
    await waitFor(() => expect(screen.getByTestId("list")).toHaveAttribute("data-shown", "a.md"));
    fireEvent.pointerDown(tab("map").closest(".dv-tab") as HTMLElement);
    await waitFor(() => expect(screen.getByTestId("list")).not.toHaveAttribute("data-shown"));
  });

  it("still has what was opened on a phone once the window is wide again", async () => {
    setup();
    fireEvent.doubleClick(await pick("a.md"));
    resize(true);
    await waitFor(() => expect(tabs()).toContain("files"));
    fireEvent.pointerDown(tab("files").closest(".dv-tab") as HTMLElement);
    fireEvent.doubleClick(await pick("deep/b.csv"));
    await waitFor(() => expect(tabs()).toContain("b.csv"));

    resize(false);
    await waitFor(() => expect(tabs()).toContain("b.csv"));
    expect(tabs().filter((name) => name === "a.md")).toHaveLength(1);
    expect(tabs().filter((name) => name === "files")).toHaveLength(1);
  });
});

const bar = (name: string | RegExp) =>
  within(screen.getByRole("navigation", { name: "Views" })).getByRole("button", { name });

describe("the bar", () => {
  it("stays open when the file list's own tab is clicked", async () => {
    setup();
    await pick("a.md");
    const click = createEvent.click(tab("files"));
    fireEvent(tab("files"), click);
    expect(click.defaultPrevented).toBe(true);
    const other = createEvent.click(tab("map"));
    fireEvent(tab("map"), other);
    expect(other.defaultPrevented).toBe(false);
  });

  it("puts the files away and brings them back, as Ctrl+B does", async () => {
    setup();
    await pick("a.md");
    // Not in use, and one click is enough: it has no other way to close.
    expect(bar("files")).not.toHaveAttribute("aria-current");
    fireEvent.click(bar("files"));
    await waitFor(() => expect(bar("files, hidden")).toBeInTheDocument());
    fireEvent.click(bar("files, hidden"));
    await waitFor(() => expect(bar("files")).toHaveAttribute("aria-pressed", "true"));
    fireEvent.keyDown(window, { code: "KeyB", ctrlKey: true });
    await waitFor(() => expect(bar("files, hidden")).toBeInTheDocument());
  });

  it("shows the files or the search at the left, one at a time (BW-07-34)", async () => {
    setup();
    await pick("a.md");
    // Closed until asked for, and that isn't said as if someone had put it away.
    expect(bar("search")).toHaveAttribute("aria-pressed", "false");
    fireEvent.keyDown(window, { code: "KeyF", ctrlKey: true, shiftKey: true });
    await waitFor(() => expect(bar("search")).toHaveAttribute("aria-pressed", "true"));
    expect(bar("files")).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(bar("files"));
    await waitFor(() => expect(bar("files")).toHaveAttribute("aria-pressed", "true"));
    expect(bar("search")).toHaveAttribute("aria-pressed", "false");
  });

  it("has no strip over the files until another view stands with them (BW-07-30)", async () => {
    setup();
    await pick("a.md");
    const strip = () =>
      tab("files")
        .closest(".dv-groupview")
        ?.querySelector<HTMLElement>(".dv-tabs-and-actions-container");
    await waitFor(() => expect(strip()).not.toBeVisible());
    expect(tab("map")).toBeVisible();
  });

  it("brings a view behind another tab forward, and never puts one of several away", async () => {
    setup();
    await pick("a.md");
    fireEvent.click(bar("graph"));
    await waitFor(() => expect(bar("graph")).toHaveAttribute("data-place", "shown"));
    fireEvent.click(bar("graph"));
    expect(bar("graph")).toHaveAttribute("data-place", "shown");
    expect(bar("map")).toHaveAttribute("data-place", "behind");
  });

  it("marks the one view in use: a file is of the files, and a click uses a view before it goes", async () => {
    setup();
    const used = () =>
      within(screen.getByRole("navigation", { name: "Views" }))
        .getAllByRole("button")
        .filter((each) => each.hasAttribute("aria-current"))
        .map((each) => each.getAttribute("aria-label"));
    await waitFor(() => expect(used()).toEqual(["map"]));
    fireEvent.click(await pick("a.md"));
    await waitFor(() => expect(used()).toEqual(["files"]));
    fireEvent.click(bar("graph"));
    await waitFor(() => expect(used()).toEqual(["graph"]));
    fireEvent.click(bar("timeline"));
    await waitFor(() => expect(used()).toEqual(["timeline"]));
    expect(bar("timeline")).toHaveAttribute("data-place", "shown");
    fireEvent.click(bar("timeline"));
    await waitFor(() => expect(bar("timeline, hidden")).toBeInTheDocument());
    expect(used()).toHaveLength(1);
  });

  it("puts a closed view back at its place among the tabs", async () => {
    setup();
    await pick("a.md");
    const before = tabs();
    fireEvent.click(within(tab("graph")).getByRole("button", { name: "Close tab" }));
    await waitFor(() => expect(tabs()).not.toContain("graph"));
    fireEvent.click(bar("graph, hidden"));
    await waitFor(() => expect(tabs()).toEqual(before));
  });

  it("switches tabs on a phone, where nothing can be put away", async () => {
    setup();
    await pick("a.md");
    resize(true);
    fireEvent.keyDown(window, { code: "KeyB", ctrlKey: true });
    expect(tabs()).toContain("files");
    fireEvent.click(bar("proof"));
    await waitFor(() => expect(bar("proof")).toHaveAttribute("data-place", "shown"));
    expect(screen.queryByRole("button", { name: "Close tab" })).toBeNull();
  });
});
