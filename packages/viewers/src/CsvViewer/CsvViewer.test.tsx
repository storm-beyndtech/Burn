// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { TooltipProvider } from "@burn/ui";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { CaseLinks } from "../links";
import { CsvViewer, type CsvViewerProps, isTableFile } from "./CsvViewer";
import { comparing, kindOf, recordsOf, separatorOf } from "./table";

beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(cleanup);

const key = (letter: string) => letter.repeat(44);
const text = `wallet,lamports,note\n${key("B")},9007199254740993,"one, with a comma"\n${key("A")},9007199254740992,\n${key("C")},70,"two\nlines"\nx`;
const small = `wallet,lamports\n${key("B")},100\n${key("A")},9\n`;
const named = (value: string) =>
  value === key("A") ? { type: "node", id: "wallet:a", title: "WAL-001" } : null;
const links: CaseLinks = { linked: named, named };
const view = (props: Partial<CsvViewerProps> = {}) => (
  <TooltipProvider>
    <CsvViewer path="data/a.csv" text={small} links={links} onOpen={() => {}} {...props} />
  </TooltipProvider>
);
const firstCells = () =>
  screen.getAllByRole("rowheader").map((header) => header.parentElement?.children[2]?.textContent);

describe("CsvViewer", () => {
  it("shows each value as the file has it, under its column", () => {
    render(view());
    expect(screen.getByRole("table", { name: "data/a.csv" })).toHaveAttribute("aria-rowcount", "3");
    expect(screen.getByText("2 rows")).toBeInTheDocument();
    expect(firstCells()).toEqual(["100", "9"]);
    expect(screen.getAllByRole("columnheader")[2]).toHaveAttribute("data-align", "end");
  });

  it("sorts up, down and back to the file's order", () => {
    render(view());
    const sort = screen.getByRole("button", { name: "lamports" });
    fireEvent.click(sort);
    expect(firstCells()).toEqual(["9", "100"]);
    expect(sort.parentElement).toHaveAttribute("aria-sort", "ascending");
    fireEvent.click(sort);
    expect(firstCells()).toEqual(["100", "9"]);
    fireEvent.click(sort);
    expect(sort.parentElement).not.toHaveAttribute("aria-sort");
  });

  it("opens what the case knows, and nothing else", () => {
    const onOpen = vi.fn();
    render(view({ onOpen }));
    const buttons = screen
      .getAllByRole("cell")
      .flatMap((cell) => [...cell.querySelectorAll("button")]);
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0] as HTMLElement);
    expect(onOpen).toHaveBeenCalledWith({ type: "node", id: "wallet:a", title: "WAL-001" });
  });

  it("marks the line asked for, and shows the file's own text", () => {
    render(view({ place: { line: 3 } }));
    expect(document.querySelector("tr[data-place]")).toHaveTextContent("9");
    fireEvent.click(screen.getByRole("button", { name: "Show the file's own text" }));
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("textbox")).toHaveTextContent(key("B"));
  });

  it("shows a file that isn't a table as text, and says why", () => {
    render(view({ text: 'a,b\n"c,d\n' }));
    expect(screen.getByText("The quote opened on line 2 is never closed.")).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveTextContent('"c,d');
  });

  it("holds the place, and says why a file couldn't be read", () => {
    const { rerender } = render(view({ loading: true }));
    expect(screen.getByRole("status")).toBeInTheDocument();
    rerender(view({ error: "It isn't text (UTF-8)." }));
    expect(screen.getByText("It isn't text (UTF-8).")).toBeInTheDocument();
    rerender(view({ text: "" }));
    expect(screen.getByText("This file is empty")).toBeInTheDocument();
  });
});

describe("table", () => {
  it("reads quotes, line breaks in a value, short rows and the line each starts on", () => {
    expect(recordsOf(text, ",").map(({ line, cells }) => [line, cells.at(-1)])).toEqual([
      [1, "note"],
      [2, "one, with a comma"],
      [3, ""],
      [4, "two\nlines"],
      [6, "x"],
    ]);
    expect(recordsOf('\ufeffa\t"b ""c"""\r\n\r\nd\t', "\t")).toEqual([
      { line: 1, cells: ["a", 'b "c"'] },
      { line: 3, cells: ["d", ""] },
    ]);
  });

  it("knows the separator, and what a column holds", () => {
    expect([separatorOf("a,b\n"), separatorOf("a\tb"), separatorOf("a;b;c,d")]).toEqual([
      ",",
      "\t",
      ";",
    ]);
    expect([
      kindOf(["1", "", "-2.5"]),
      kindOf([key("A")]),
      kindOf(["1", "x"]),
      kindOf([""]),
    ]).toEqual(["number", "key", "text", "text"]);
    expect(isTableFile("a.TSV")).toBe(true);
  });

  it("sorts numbers longer than a float can hold, and leaves gaps last", () => {
    const rows = ["9007199254740993", "", "9007199254740992", "-3", "0.5", "-20"].map((value) => ({
      line: 1,
      cells: [value],
    }));
    expect(rows.sort(comparing("number", 0)).map(({ cells }) => cells[0])).toEqual([
      "-20",
      "-3",
      "0.5",
      "9007199254740992",
      "9007199254740993",
      "",
    ]);
  });
});
