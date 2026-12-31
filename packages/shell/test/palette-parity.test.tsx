import { ThemeProvider } from "@burn/themes";
import { TooltipProvider } from "@burn/ui";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import {
  createLayout,
  createViewsRegistry,
  defaultArrangement,
  Frame,
  placeholderViews,
} from "../src";
import { tabMenu } from "../src/chrome/Workspace";

// BW-07-08: what a button or a menu does, the palette does too.

// jsdom has no WebGL, and sigma, which the shell's barrel brings, reads its constants as it loads.
vi.hoisted(() => {
  const constants = new Proxy({}, { get: () => 0 });
  const scope = globalThis as Record<string, unknown>;
  scope.WebGLRenderingContext ??= constants;
  scope.WebGL2RenderingContext ??= constants;
});
beforeAll(() => {
  Element.prototype.scrollIntoView ??= () => {};
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(cleanup);

const views = createViewsRegistry(placeholderViews(defaultArrangement));

/** What each control is called, and the command that does the same. */
const does: Record<string, string> = {
  "Split right": "Split right",
  "Split down": "Split down",
  Float: "Float, or put back",
  "Put back": "Float, or put back",
  "Open in a window": "Open in a window",
  "Full screen": "Full screen",
  "Exit full screen": "Full screen",
  Close: "Close tab",
  "Close tab": "Close tab",
  "Undo layout change": "Undo layout change",
  "Reset layout": "Reset layout",
  Expand: "Expand or shrink the timeline",
  Shrink: "Expand or shrink the timeline",
  "Find a file or a command": "Go to file",
  "Burn Dark": "Use Rugburn Dark",
  "Open a case folder": "Open a case folder",
  "Read a wallet": "Read a wallet",
  search: "Search every file",
  // A view on screen is put away by its item, and one that isn't is shown by it.
  ...Object.fromEntries(
    views
      .list()
      .filter(({ id }) => id !== "search")
      .flatMap(({ title }) => [[title, `(?:Show|Hide) ${title}`]]),
  ),
};

it("has everything the frame's buttons and the tabs' menu do", async () => {
  render(
    <ThemeProvider>
      <TooltipProvider>
        <Frame
          views={views}
          onOpenCase={() => {}}
          reader={{ type: "reader", id: "Read a wallet", title: "read a wallet" }}
        />
      </TooltipProvider>
    </ThemeProvider>,
  );
  await screen.findAllByRole("button", { name: "Full screen" });
  const buttons = within(screen.getByTestId("frame"))
    .getAllByRole("button")
    // What a view holds is the view's own; this is about the frame around it.
    .filter((button) => !button.closest("[data-testid=placeholder-view]"))
    .map((button) => (button.getAttribute("aria-label") ?? button.textContent ?? "").trim())
    .filter(Boolean)
    .map((name) => name.replace(/, hidden$/, "").replace(/(?:Ctrl|⌘)P$/, ""));
  const panel = { id: "map", params: {}, api: {} };
  const group = { api: { location: { type: "grid" } }, panels: [panel, panel] };
  const menu = tabMenu(createLayout(), {
    panel,
    group,
  } as unknown as Parameters<typeof tabMenu>[1]).flatMap((each) =>
    each === "separator" ? [] : [each.label],
  );
  // A change to undo, so that undoing is offered.
  fireEvent.keyDown(window, { code: "KeyB", ctrlKey: true });

  fireEvent.keyDown(window, { code: "KeyK", ctrlKey: true });
  const listed = screen
    .getAllByRole("option")
    .map((option) => option.querySelector("[title]")?.getAttribute("title") ?? "");
  const missing = [...new Set([...buttons, ...menu])].filter((name) => {
    const title = does[name];
    return !title || !listed.some((each) => new RegExp(`^${title}$`).test(each));
  });
  expect(missing).toEqual([]);
});
