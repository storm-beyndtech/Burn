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
    component: ({ item }) => <p data-testid="file">{item.id}</p>,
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

describe("the sidebar's button", () => {
  it("stays open when its own tab is clicked", async () => {
    setup();
    await pick("a.md");
    const click = createEvent.click(tab("files"));
    fireEvent(tab("files"), click);
    expect(click.defaultPrevented).toBe(true);
    const other = createEvent.click(tab("map"));
    fireEvent(tab("map"), other);
    expect(other.defaultPrevented).toBe(false);
  });

  it("hides the left side from its own strip, and shows it from the main one", async () => {
    setup();
    await pick("a.md");
    fireEvent.click(screen.getByRole("button", { name: "Hide the sidebar" }));
    const show = await screen.findByRole("button", { name: "Show the sidebar" });
    fireEvent.click(show);
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Show the sidebar" })).toBeNull(),
    );
    expect(screen.getByRole("button", { name: "Hide the sidebar" })).toBeInTheDocument();
  });

  it("follows Ctrl+B, and is not on a phone, where there are no sides", async () => {
    setup();
    await pick("a.md");
    fireEvent.keyDown(window, { code: "KeyB", ctrlKey: true });
    expect(await screen.findByRole("button", { name: "Show the sidebar" })).toBeInTheDocument();
    fireEvent.keyDown(window, { code: "KeyB", ctrlKey: true });
    resize(true);
    expect(screen.queryByRole("button", { name: /sidebar/ })).toBeNull();
    fireEvent.keyDown(window, { code: "KeyB", ctrlKey: true });
    await waitFor(() => expect(document.querySelectorAll(".dv-edge-group:empty")).toHaveLength(0));
    expect(screen.queryByRole("button", { name: /sidebar/ })).toBeNull();
  });
});
