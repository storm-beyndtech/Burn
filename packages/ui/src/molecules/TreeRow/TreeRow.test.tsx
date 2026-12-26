import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TreeRow } from "./TreeRow";

afterEach(cleanup);

const row = () => screen.getByRole("treeitem");
const file = { depth: 0, label: "WAL-001.md", path: "entities/WAL-001.md", kind: "file" } as const;
const folder = { depth: 0, label: "entities", path: "entities", kind: "folder" } as const;

describe("TreeRow", () => {
  it("shows a file's whole name beside its glyph", () => {
    render(<TreeRow {...file} />);

    expect(row()).toHaveAccessibleName("WAL-001.md");
    expect(screen.getByText("WAL-001.md")).toBeInTheDocument();
    expect(row()).not.toHaveAttribute("aria-expanded");
    expect(screen.getByTestId("file-icon")).toHaveAttribute("data-glyph", "markdown");
    expect(screen.queryByTestId("icon")).toBeNull();
  });

  it("keeps the end of a long name, where names that begin alike differ", () => {
    const label = "trace-of-the-first-wallet-2026-01.md";
    render(<TreeRow {...file} label={label} />);

    expect(row()).toHaveAccessibleName(label);
    expect(screen.getByText("026-01.md")).toBeInTheDocument();
    expect(screen.getByTitle(label)).toBeInTheDocument();
  });

  it.each([".gitignore", "LICENSE"])("leaves %s in one piece", (label) => {
    render(<TreeRow {...file} label={label} />);

    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it("says whether a folder is open, and draws it so", () => {
    const glyphs = () => screen.getAllByTestId("icon").map((icon) => icon.dataset.icon);
    const { rerender } = render(<TreeRow {...folder} label="v1.2" />);
    expect(row()).toHaveAttribute("aria-expanded", "false");
    expect(glyphs()).toEqual(["chevron-right"]);
    expect(screen.getByText("v1.2")).toBeInTheDocument();

    rerender(<TreeRow {...folder} expanded />);
    expect(row()).toHaveAttribute("aria-expanded", "true");
    expect(glyphs()).toEqual(["chevron-down"]);
  });

  it("says how deep it is, and which file is on screen", () => {
    render(<TreeRow {...file} depth={2} selected focused />);

    expect(row()).toHaveAttribute("aria-level", "3");
    expect(row()).toHaveAttribute("aria-selected", "true");
    expect(row()).toHaveAttribute("data-focused");
  });

  it("puts what it is given at the end, and passes the pointer on", () => {
    const onClick = vi.fn();
    render(<TreeRow {...folder} decorations="350" onClick={onClick} />);

    expect(row()).toHaveTextContent(/^entities350$/);
    fireEvent.click(row());
    expect(onClick).toHaveBeenCalledOnce();
  });
});
