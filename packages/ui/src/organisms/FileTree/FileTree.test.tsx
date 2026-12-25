import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRef, useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { FileTree, type FileTreeProps } from "./FileTree";
import type { TreeNode } from "./rows";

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

const file = (path: string): TreeNode => ({
  path,
  name: path.split("/").at(-1) ?? path,
  kind: "file",
});
const nodes: TreeNode[] = [
  {
    ...file("wallets"),
    kind: "folder",
    count: 1234,
    children: [file("wallets/W-1.md"), file("wallets/W-2.md")],
  },
  file("case.md"),
];

function Tree({ open = [], ...props }: Partial<FileTreeProps> & { open?: string[] }) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set(open));
  return (
    <FileTree
      nodes={nodes}
      label="Files"
      expanded={expanded}
      onExpandedChange={setExpanded}
      onOpen={() => {}}
      {...props}
    />
  );
}
const names = () =>
  screen.getAllByRole("treeitem").map((row) => row.querySelector("[title]")?.textContent);
const row = (name: RegExp) => screen.getByRole("treeitem", { name });

describe("FileTree", () => {
  it("shows the top, and how much each folder holds", () => {
    render(<Tree />);

    expect(screen.getByRole("tree", { name: "Files" })).toBeInTheDocument();
    expect(names()).toEqual(["wallets", "case.md"]);
    expect(row(/wallets/)).toHaveTextContent("1,234");
    expect(row(/wallets/)).toHaveAttribute("aria-setsize", "2");
  });

  it("opens and shuts a folder with a click, and once with a double click", () => {
    const onOpen = vi.fn();
    render(<Tree onOpen={onOpen} />);
    fireEvent.click(row(/wallets/), { detail: 1 });
    expect(names()).toEqual(["wallets", "W-1.md", "W-2.md", "case.md"]);
    fireEvent.click(row(/wallets/), { detail: 2 });
    fireEvent.doubleClick(row(/wallets/));
    expect(names()).toHaveLength(4);
    fireEvent.click(row(/wallets/), { detail: 1 });
    expect(names()).toHaveLength(2);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("looks at a file with a click and keeps it with a double click", () => {
    const onOpen = vi.fn();
    render(<Tree onOpen={onOpen} />);
    fireEvent.click(row(/case/));
    expect(onOpen).toHaveBeenLastCalledWith("case.md", { pin: false });
    fireEvent.doubleClick(row(/case/));
    expect(onOpen).toHaveBeenLastCalledWith("case.md", { pin: true });
  });

  it("marks the file on screen, and starts the keys there", () => {
    render(<Tree open={["wallets"]} selected="wallets/W-2.md" />);

    expect(screen.getAllByRole("treeitem", { selected: true })).toEqual([row(/W-2/)]);
    expect(screen.getByRole("tree")).toHaveAttribute("aria-activedescendant", row(/W-2/).id);
  });

  it("draws only the rows in view, and brings the file on screen into it", () => {
    const many = Array.from({ length: 10_000 }, (_, index) => file(`F-${index}.md`));
    // Looked up directly: finding a role among this many rows takes seconds on a busy machine.
    const drawn = () => document.querySelectorAll('[role="treeitem"]').length;
    const named = (name: string) => screen.getByTitle(name).closest('[role="treeitem"]');
    const viewport = createRef<HTMLDivElement>();
    const { rerender } = render(<Tree nodes={many} viewportRef={viewport} />);
    expect(drawn()).toBeGreaterThan(0);
    expect(drawn()).toBeLessThan(80);
    expect(viewport.current).toBe(screen.getByRole("tree"));

    rerender(<Tree nodes={many} viewportRef={viewport} selected="F-9000.md" />);
    const tree = screen.getByRole("tree");
    expect(tree.scrollTop).toBeGreaterThan(8900 * 28);
    act(() => {
      fireEvent.scroll(tree);
    });
    expect(named("F-9000.md")).toHaveAttribute("aria-selected", "true");
    expect(drawn()).toBeLessThan(80);

    // Scrolled away by hand, the row the keys are on isn't drawn, so nothing names it.
    tree.scrollTop = 0;
    fireEvent.scroll(tree);
    expect(tree).not.toHaveAttribute("aria-activedescendant");
    fireEvent.keyDown(tree, { key: "ArrowDown" });
    fireEvent.scroll(tree);
    expect(tree).toHaveAttribute("aria-activedescendant", named("F-9001.md")?.id);
  });
});
