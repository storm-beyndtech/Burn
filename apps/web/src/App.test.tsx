import "@testing-library/jest-dom/vitest";
import { buildIndex, type CaseFile, snapshotIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { defaultArrangement, placeholderViews } from "@burn/shell";
import { ThemeProvider } from "@burn/themes";
import { projectProof } from "@burn/viz";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { type CaseWorker, deskSlice, loadSampleCase, readRuns } from "./case";
import { caseViews } from "./views";

// jsdom has no WebGL, and sigma reads WebGL's constants as it loads. No canvas starts here (the
// case is pending or failed), so the constants only need to exist.
vi.hoisted(() => {
  const constants = new Proxy({}, { get: () => 0 });
  const scope = globalThis as Record<string, unknown>;
  scope.WebGLRenderingContext ??= constants;
  scope.WebGL2RenderingContext ??= constants;
});

beforeAll(() => {
  // jsdom has no ResizeObserver; dockview and the scroll areas only need it to exist.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

afterEach(cleanup);

/** A case that never finishes loading. */
const pending = () => new Promise<never>(() => {});

describe("App", () => {
  it("renders the frame: the views down the side, the workspace and the status bar", () => {
    // As main.tsx mounts it: the status bar names the theme in use.
    render(
      <ThemeProvider>
        <App load={pending} />
      </ThemeProvider>,
    );

    // The title bar goes to anything (BW-07-34), and names no case before there is one.
    const banner = screen.getByRole("banner");
    expect(banner).toContainElement(
      screen.getByRole("button", { name: /^Find a file or a command/ }),
    );
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(screen.getByRole("navigation", { name: "Views" })).toHaveTextContent("");
    expect(screen.getByRole("button", { name: "files" })).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toHaveTextContent("Burn Dark");
  });

  it("shows the views why the case couldn't be opened", async () => {
    render(
      <ThemeProvider>
        <App load={() => Promise.reject(new Error("the worker failed"))} />
      </ThemeProvider>,
    );

    expect(
      await screen.findAllByText("The case couldn't be read: the worker failed"),
    ).not.toHaveLength(0);
  });
});

describe("the app's views (BW-06-19)", () => {
  it("fills every slot, so nothing unfinished is on screen", () => {
    const placeholders = placeholderViews(defaultArrangement);
    const views = caseViews().list();

    expect(views.map((view) => view.id)).toEqual(placeholders.map((view) => view.id));
    for (const { id, title, stateKey, component: View } of views) {
      expect(title).toBe(placeholders.find((entry) => entry.id === id)?.title);
      render(
        <ThemeProvider>
          <View panelId={id} stateKey={stateKey} visible />
        </ThemeProvider>,
      );
      expect(screen.queryByTestId("placeholder-view"), id).toBeNull();
      cleanup();
    }
    // The canvases keep their camera and layout while their tab is hidden.
    expect(views.find((view) => view.id === "map")?.renderer).toBe("always");
    expect(views.find((view) => view.id === "graph")?.renderer).toBe("always");
  });
});

describe("the sample case", () => {
  it("comes with its files, to list and to read", async () => {
    const files = { "a.md": new TextEncoder().encode("# A") };
    const terminate = vi.fn();
    const worker: CaseWorker = {
      addEventListener(type: string, listener: (event: never) => void) {
        const data = { type: "loaded", snapshot: snapshotIndex(buildIndex([])), runs: [], files };
        if (type === "message") queueMicrotask(() => listener({ data } as never));
      },
      terminate,
    };
    const { source } = await loadSampleCase(() => worker);

    expect(await source.list()).toEqual([{ kind: "file", path: "a.md", size: 3 }]);
    expect(new TextDecoder().decode(await source.read("a.md"))).toBe("# A");
    expect(terminate).toHaveBeenCalledOnce();
  });

  it("is the desk's notes, its launches and the transfers between the wallets they name", async () => {
    const files = await generateLaunchDesk(1);
    const slice = deskSlice(files);
    const rows = (content: string) => content.trimEnd().split("\n").length - 1;
    const all = files.find((file) => file.path === "data/derived/transfers.csv");
    const kept = slice.find((file) => file.path === "data/derived/transfers.csv");
    if (!all || !kept) throw new Error("no transfers");

    expect(slice.filter((file) => file.path.endsWith(".md"))).toHaveLength(
      files.filter((file) => file.path.endsWith(".md")).length,
    );
    const others = slice.filter((file) => !file.path.endsWith(".md") && file !== kept);
    expect(others.map((file) => file.path)).toEqual(["data/derived/desk_coins.json"]);
    // About a fifth of the desk's 99,000 transfers.
    expect(rows(all.content)).toBeGreaterThan(95_000);
    expect(rows(kept.content)).toBeGreaterThan(18_000);
    expect(rows(kept.content)).toBeLessThan(23_000);
    expect(kept.content.split("\n")[0]).toBe(all.content.split("\n")[0]);
    expect(readRuns(files)).toHaveLength(2000);
  }, 30_000);

  it("has the whole desk's gaps and no others: every receipt a claim cites came with it", async () => {
    const files = await generateLaunchDesk(1);
    const gaps = (of: CaseFile[]) =>
      projectProof(buildIndex(of)).proofs.map(({ id, gaps, supports }) => [id, gaps, supports]);
    expect(gaps(deskSlice(files))).toEqual(gaps(files));
  }, 30_000);
});
