// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { buildIndex } from "@burn/case-model";
import { TooltipProvider } from "@burn/ui";
import { EditorView } from "@codemirror/view";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { linksIn } from "../links";
import { targetOf } from "./dress";
import { isNoteFile, MarkdownViewer, type MarkdownViewerProps, NoteTab } from "./MarkdownViewer";
import { links, note } from "./sample";

afterEach(cleanup);

const view = (props: Partial<MarkdownViewerProps> = {}) => (
  <TooltipProvider>
    <MarkdownViewer path="notes/a.md" source={note} links={links} onOpen={() => {}} {...props} />
  </TooltipProvider>
);
/** A short note, drawn. */
const page = (source: string, props: Partial<MarkdownViewerProps> = {}) => {
  render(view({ source, ...props }));
  return screen.getByRole("document");
};
const lines = () => [...document.querySelectorAll(".cm-line")].map((line) => line.textContent);

describe("MarkdownViewer", () => {
  it("draws the note and keeps every character of it", () => {
    const text = page(note);

    expect(text).toHaveAccessibleName("notes/a.md");
    expect(EditorView.findFromDOM(text)?.state.doc.toString()).toBe(note);
    expect(within(text).getByRole("heading", { level: 1 })).toHaveTextContent(/^INT-017, a relay$/);
    expect(within(text).getByRole("heading", { level: 2 })).toHaveTextContent(/^What it did$/);
    expect(text).not.toHaveTextContent("**");
    expect(text).toHaveAttribute("contenteditable", "false");
    expect(text).not.toHaveAttribute("aria-multiline");
  });

  it("hides the marks and leaves brackets that aren't a link", () => {
    page("**a** *b* ~~c~~ `d` \\*e\\* &amp; [f] [g](http://h.i) <!-- j -->");
    expect(lines()).toEqual(["a b c d *e* & [f] g <!-- j -->"]);
  });

  it("colours a code block by the language it names, and leaves an unknown one plain", () => {
    const coloured = () =>
      [...document.querySelectorAll(".cm-line span")].map((s) => s.textContent);
    page("```py\ndef tally():\n    return 1\n```\n\n```words\ndef tally\n```");
    expect(coloured().filter((word) => word === "def")).toHaveLength(1);
    expect(coloured()).toContain("return");
  });

  it("numbers, bullets and ticks a list, a step in for each level", () => {
    page("- one\n  1. two\n- [x] three\n- [ ] four");
    expect(lines()).toEqual(["•one", "1.two", "three", "four"]);
    expect(screen.getByRole("img", { name: "Done" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "To do" })).toBeInTheDocument();
    const depths = [...document.querySelectorAll<HTMLElement>(".md-item")].map((line) =>
      line.style.getPropertyValue("--md-depth"),
    );
    expect(depths).toEqual(["0", "1", "0", "0"]);
  });

  it("draws a table with its empty cells, links and columns in place", () => {
    page("| a | b | c |\n|---|--:|---|\n| [[WAL-001\\|hub]] |  | **x**<br>y |\n| 1 |");
    const rows = screen
      .getAllByRole("row")
      .map((row) => [...row.children].map((c) => c.textContent));
    expect(rows).toEqual([
      ["a", "b", "c"],
      ["hub", "", "x\ny"],
      ["1", "", ""],
    ]);
    expect(screen.getAllByRole("columnheader")[1]).toHaveAttribute("data-align", "end");
    expect(screen.getByRole("link", { name: "hub" })).toBeInTheDocument();
  });

  it("shows the first properties, and the rest when asked", () => {
    page(note);
    expect(screen.getByText("funded by")).toBeVisible();
    expect(screen.getByText("wallets")).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "2 more" }));
    expect(screen.getByText("wallets")).toBeVisible();
    expect(screen.getByRole("button", { name: "Show fewer" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("opens what a link names, by click and by Enter", () => {
    const onOpen = vi.fn();
    page("[[WAL-001|hub]] `OBS-014` [b](../b%20c.md)", { onOpen });
    fireEvent.click(screen.getByRole("link", { name: "hub" }));
    expect(onOpen).toHaveBeenLastCalledWith({
      type: "node",
      id: "made-up:WAL-001",
      title: "WAL-001",
    });
    fireEvent.keyDown(screen.getByRole("link", { name: "OBS-014" }), { key: "Enter" });
    expect(onOpen).toHaveBeenLastCalledWith(expect.objectContaining({ title: "OBS-014" }));
    fireEvent.click(screen.getByRole("link", { name: "b" }));
    expect(onOpen).toHaveBeenLastCalledWith({ type: "file", id: "b c.md", title: "b c.md" });
  });

  it("reads a link in backticks as the link it is, and one to nothing as code", () => {
    page("`[[WAL-001|the hub]]` `[[WAL-404]]`");
    expect(lines()).toEqual(["the hub [[WAL-404]]"]);
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it("joins lines wrapped by an editor, and keeps the breaks someone meant", () => {
    const long =
      "The segment between the two is not the straight path that\nthe case: traced at first.";
    page(`${long}\n\n> ${long.replace("\n", "\n> ")}\n\nAddress: ${"x".repeat(44)}\nChain: two`);
    const joined = long.replace("\n", " ");
    expect(lines()).toEqual([joined, "", joined, "", `Address: ${"x".repeat(44)}`, "Chain: two"]);
  });

  it("leaves a text file's words alone, with what the case knows a click away", () => {
    page("---\n# not a *heading*\nWAL-001, and WAL-404\n", { plain: true });
    expect(lines()).toEqual(["---", "# not a *heading*", "WAL-001, and WAL-404", ""]);
    expect(screen.getAllByRole("link").map(({ textContent }) => textContent)).toEqual(["WAL-001"]);
  });

  it("says a name has nothing behind it, but not while the case loads", () => {
    const { rerender } = render(view({ source: "[[WAL-404]]", links: null }));
    expect(document.querySelector(".md-missing")).toBeNull();
    rerender(view({ source: "[[WAL-404]]" }));
    expect(document.querySelector(".md-missing")).toHaveTextContent("WAL-404");
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("sends the web to a new tab and never runs or fetches anything", () => {
    page("[a](https://x.y) [b](javascript:alert(1)) ![c](https://x.y/z.png) <img src=q>");
    expect(screen.getByRole("link", { name: "a" })).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByRole("link", { name: "a" })).toHaveAttribute("target", "_blank");
    expect(screen.queryByRole("link", { name: "b" })).toBeNull();
    expect(document.querySelector("img[src]")).toBeNull();
  });

  it("says a claim's tier in words, and that one has no receipt", () => {
    page("> [!claim derived 0.8] Paid, see [[OBS-014]]. ^c-1\n\n> [!claim observed 1] Bare.");
    expect(lines()[0]).toBe("Claim · derived · 0.8Paid, see OBS-014. ");
    expect(lines()[2]).toBe("Claim · observed · 1 · no receiptBare.");
    expect(document.querySelector(".md-claim-derived")).toHaveTextContent("Paid");
  });

  it("marks the line asked for, in the text, a table or the properties", () => {
    const { rerender } = render(view({ place: { line: 18 } }));
    expect(document.querySelector(".cm-place")).toHaveTextContent("The plan was");
    rerender(view({ place: { line: 12 } }));
    expect(document.querySelector(".cm-place")).toHaveTextContent("wallets");
    expect(screen.getByText("wallets")).toBeVisible();
    rerender(view({ source: "| a |\n|---|\n| b |", place: { line: 3 } }));
    expect(document.querySelector("tr.cm-place")).toHaveTextContent("b");
  });

  it("shows the file's own text, with its line numbers", () => {
    page("# a **b**");
    const button = screen.getByRole("button", { name: "Show the file's own text" });
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(lines()).toEqual(["# a **b**"]);
    expect(document.querySelector(".cm-lineNumbers")).toHaveTextContent("1");
  });

  it("holds the place, and says why a note couldn't be read", () => {
    const onRetry = vi.fn();
    const { rerender } = render(view({ loading: true }));
    expect(screen.getByRole("status")).toBeInTheDocument();
    rerender(view({ error: "It isn't text (UTF-8).", onRetry }));
    fireEvent.click(screen.getByRole("button", { name: /try again|retry/i }));
    expect(onRetry).toHaveBeenCalledOnce();
    rerender(view({ source: "" }));
    expect(screen.getByText("This file is empty")).toBeInTheDocument();
  });
});

describe("targetOf", () => {
  it("stays inside the case, and leaves other schemes alone", () => {
    expect(targetOf("../x/b.md#c", "notes/a.md")).toEqual({
      to: "item",
      item: { type: "file", id: "x/b.md", title: "b.md" },
    });
    expect(targetOf("../../b.md", "notes/a.md")).toBeNull();
    expect(targetOf("file:///etc/hosts", "a.md")).toBeNull();
    expect(targetOf("//x.y/z", "a.md")).toBeNull();
    expect(targetOf("#how-it-went", "a.md")).toEqual({ to: "heading", heading: "how-it-went" });
  });
});

describe("NoteTab", () => {
  it("resolves names as the case's index does", async () => {
    const files = [
      { path: "notes/a.md", content: "To [[B]] and [[nowhere]].\n" },
      { path: "notes/deep/b.md", content: "# B\n" },
    ];
    const onOpen = vi.fn();
    const read = async () => new TextEncoder().encode(files[0]?.content);
    const item = { type: "file", id: "notes/a.md", title: "a.md" };
    render(
      <TooltipProvider>
        <NoteTab item={item} index={buildIndex(files)} read={read} onOpen={onOpen} />
      </TooltipProvider>,
    );
    await waitFor(() => screen.getByRole("link", { name: "B" }));
    fireEvent.click(screen.getByRole("link", { name: "B" }));
    expect(onOpen).toHaveBeenCalledWith({ type: "file", id: "notes/deep/b.md", title: "b.md" });
    expect(document.querySelector(".md-missing")).toHaveTextContent("nowhere");
  });

  it("takes notes only, and a word that names nothing for certain stays a word", () => {
    expect(isNoteFile("a/B.MD")).toBe(true);
    expect(isNoteFile("a.md.gz")).toBe(false);
    const index = buildIndex([{ path: "Timeline.md", content: "x" }]);
    expect(linksIn(index).named("Timeline")).toBeNull();
    expect(linksIn(index).named("Timeline.md")).toMatchObject({ type: "file", id: "Timeline.md" });
    expect(linksIn(index).linked("timeline")).toMatchObject({ id: "Timeline.md" });
  });
});
