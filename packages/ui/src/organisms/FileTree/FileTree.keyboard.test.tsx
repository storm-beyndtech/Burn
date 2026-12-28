import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FileTree } from "./FileTree";
import type { TreeNode } from "./rows";

// BW-07-03: the keys of VS Code's tree, and a focus that is never lost.

const file = (path: string): TreeNode => ({
  path,
  name: path.split("/").at(-1) ?? path,
  kind: "file",
});
const nodes: TreeNode[] = [
  {
    ...file("data"),
    kind: "folder",
    children: [
      { ...file("data/raw"), kind: "folder", children: [file("data/raw/deep.csv")] },
      file("data/table.csv"),
    ],
  },
  file("alpha.md"),
  file("beta.md"),
  file("bravo.md"),
];
const onOpen = vi.fn();

function Tree() {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  return (
    <FileTree
      nodes={nodes}
      label="Files"
      expanded={expanded}
      onExpandedChange={setExpanded}
      onOpen={onOpen}
    />
  );
}

const tree = () => screen.getByRole("tree");
const press = (...keys: string[]) => {
  for (const key of keys) fireEvent.keyDown(tree(), { key });
};
/** The row the tree names, which must be the one row with the ring. */
const on = () => {
  const ringed = screen.getAllByRole("treeitem").filter((row) => row.dataset.focused);
  expect(ringed.map(({ id }) => id)).toEqual([tree().getAttribute("aria-activedescendant")]);
  return ringed[0]?.querySelector("[title]")?.textContent;
};

beforeEach(() => {
  // jsdom has no ResizeObserver; the tree measures itself with it.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  onOpen.mockClear();
  render(<Tree />);
  tree().focus();
});
afterEach(cleanup);

describe("the tree's keys", () => {
  it("goes down, up, to the end and to the start", () => {
    expect(on()).toBe("data");
    press("ArrowDown", "ArrowDown");
    expect(on()).toBe("beta.md");
    press("ArrowUp");
    expect(on()).toBe("alpha.md");
    press("End");
    expect(on()).toBe("bravo.md");
    press("ArrowDown");
    expect(on()).toBe("bravo.md");
    press("Home");
    expect(on()).toBe("data");
    press("PageDown");
    expect(on()).toBe("bravo.md");
    press("PageUp");
    expect(on()).toBe("data");
  });

  it("goes into folders with the right arrow and out of them with the left", () => {
    press("ArrowRight");
    expect(on()).toBe("data");
    press("ArrowRight", "ArrowRight", "ArrowRight");
    expect(on()).toBe("deep.csv");
    press("ArrowLeft");
    expect(on()).toBe("raw");
    press("ArrowLeft", "ArrowLeft", "ArrowLeft");
    expect(on()).toBe("data");
    expect(screen.getAllByRole("treeitem")).toHaveLength(4);
  });

  it("keeps a file with Enter and looks at it with Space", () => {
    press("ArrowDown", " ");
    expect(onOpen).toHaveBeenLastCalledWith("alpha.md", { pin: false });
    press("Enter");
    expect(onOpen).toHaveBeenLastCalledWith("alpha.md", { pin: true });
    onOpen.mockClear();
    press("Home", "Enter");
    expect(screen.getAllByRole("treeitem")).toHaveLength(6);
    press(" ");
    expect(screen.getAllByRole("treeitem")).toHaveLength(4);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("goes to a name as it is typed", () => {
    press("b");
    expect(on()).toBe("beta.md");
    press("r");
    expect(on()).toBe("bravo.md");
  });

  it("keeps the focus when the folder it is in is shut with the pointer", () => {
    press("ArrowRight", "ArrowDown", "ArrowRight", "ArrowDown");
    expect(on()).toBe("deep.csv");
    // Shut from outside the tree, so the click doesn't move the keys itself.
    fireEvent.click(screen.getByRole("treeitem", { name: /^data/ }), { detail: 1 });
    expect(tree()).toHaveFocus();
    press("ArrowDown");
    expect(on()).toBe("alpha.md");
  });

  it("leaves shortcuts to the app, and Tab to the browser", () => {
    expect(fireEvent.keyDown(tree(), { key: "b", ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(tree(), { key: "Tab" })).toBe(true);
    expect(fireEvent.keyDown(tree(), { key: "ArrowDown" })).toBe(false);
    expect(on()).toBe("alpha.md");
  });

  it("shows the ring to the keys, and not to the pointer", () => {
    fireEvent.pointerDown(screen.getByRole("treeitem", { name: /alpha/ }));
    expect(screen.getAllByRole("treeitem").some((row) => row.dataset.focused)).toBe(false);
    fireEvent.click(screen.getByRole("treeitem", { name: /alpha/ }));
    press("ArrowDown");
    expect(on()).toBe("beta.md");
  });
});
