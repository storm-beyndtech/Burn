import "@testing-library/jest-dom/vitest";
import { type CaseSource, FixtureSource } from "@burn/case-model";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createViewStateStore } from "../../layout/view-state";
import { Explorer, type ExplorerProps } from "./Explorer";

beforeAll(() => {
  // jsdom has no ResizeObserver; the tree measures itself with it.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(cleanup);

const files = { "00_CASE.md": "# Case", "data/raw/a.csv": "a", "data/b.csv": "b" };
const setup = (props: Partial<ExplorerProps> = {}) => {
  const onOpen = vi.fn();
  const store = createViewStateStore();
  const source = new FixtureSource({ files });
  const all = { source, stateKey: "explorer", store, onOpen, ...props };
  return { ...render(<Explorer {...all} />), all, onOpen, source };
};
const row = (name: RegExp) => screen.findByRole("treeitem", { name });
const names = () =>
  screen.getAllByRole("treeitem").map((each) => each.querySelector("[title]")?.textContent);

describe("Explorer", () => {
  it("lists the case, and opens a file: a look on a click, to keep on a double click", async () => {
    const { onOpen } = setup();
    fireEvent.click(await row(/^data/), { detail: 1 });
    expect(names()).toEqual(["data", "raw", "b.csv", "00_CASE.md"]);

    const item = { type: "file", id: "data/b.csv", title: "b.csv" };
    fireEvent.click(await row(/^b/));
    expect(onOpen).toHaveBeenLastCalledWith(item, { pin: false });
    fireEvent.doubleClick(await row(/^b/));
    expect(onOpen).toHaveBeenLastCalledWith(item, { pin: true });
  });

  it("opens the folders of the file on screen, and leaves them to the reader after that", async () => {
    setup({ shown: "data/raw/a.csv" });
    expect(await row(/^a\.csv/)).toHaveAttribute("aria-selected", "true");

    fireEvent.click(await row(/^data/), { detail: 1 });
    expect(names()).toEqual(["data", "00_CASE.md"]);
  });

  it("keeps its open folders and its place while it is away", async () => {
    const { all, unmount } = setup();
    fireEvent.click(await row(/^data/), { detail: 1 });
    const tree = screen.getByRole("tree");
    tree.scrollTop = 40;
    fireEvent.scroll(tree);
    unmount();

    render(<Explorer {...all} />);
    expect(await row(/^b/)).toBeInTheDocument();
    expect(screen.getByRole("tree").scrollTop).toBe(40);
  });

  it("lists again when a file comes or goes, and not when one only changes", async () => {
    const source = new FixtureSource({ files });
    const list = vi.spyOn(source, "list");
    setup({ source });
    await row(/^00/);
    act(() => source.put("00_CASE.md", "# Changed"));
    expect(list).toHaveBeenCalledOnce();

    act(() => source.put("01_NEW.md", "# New"));
    expect(await row(/^01/)).toBeInTheDocument();
    act(() => source.remove("00_CASE.md"));
    await waitFor(() => expect(names()).toEqual(["data", "01_NEW.md"]));
  });

  it("waits for the case, and says when there is nothing in it", async () => {
    const { rerender, all } = setup({ source: null });
    expect(screen.getByRole("status")).toBeInTheDocument();

    rerender(<Explorer {...all} source={new FixtureSource({ files: {} })} />);
    expect(await screen.findByText("No files in this case")).toBeInTheDocument();
  });

  it("says why it can't show them, and tries again when that can help", async () => {
    const inner = new FixtureSource({ files });
    const list = vi.fn<CaseSource["list"]>().mockRejectedValueOnce(new Error("folder is gone"));
    list.mockImplementation(() => inner.list());
    const { rerender, all } = setup({ source: { list, watch: () => () => {} } });
    expect(await screen.findByText("folder is gone")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await row(/^00/)).toBeInTheDocument();

    rerender(<Explorer {...all} error="line 3 is not a claim" />);
    expect(screen.getByRole("alert")).toHaveTextContent("line 3 is not a claim");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});
