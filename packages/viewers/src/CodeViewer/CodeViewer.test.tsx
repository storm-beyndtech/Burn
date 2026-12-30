// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { codeSkin } from "@burn/themes";
import { tokenNames } from "@burn/tokens";
import { TooltipProvider } from "@burn/ui";
import { EditorView } from "@codemirror/view";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CodeTab, CodeViewer, type CodeViewerProps } from "./CodeViewer";
import { type CodeLanguage, languageNamed, languageOf } from "./languages";

afterEach(cleanup);

const text = '{\n  "fee": 5000,\n  "meta": { "err": null },\n  "keys": ["a", "b"]\n}\n';
const view = (props: Partial<CodeViewerProps> = {}) => (
  <TooltipProvider>
    <CodeViewer title="a.json" text={text} language="json" {...props} />
  </TooltipProvider>
);
const box = () => screen.getByRole("textbox");
const editor = () => EditorView.findFromDOM(box()) as EditorView;
const folds = () => document.querySelectorAll(".cm-foldPlaceholder").length;

describe("CodeViewer", () => {
  it("shows the text as it is, under its name, with line numbers", () => {
    render(view());

    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("a.json");
    expect(editor().state.doc.toString()).toBe(text);
    expect(box()).toHaveAccessibleName("a.json");
    expect(document.querySelector(".cm-lineNumbers")).toHaveTextContent("5");
  });

  it("colours JSON with the theme, and leaves text plain", () => {
    const { rerender } = render(view());
    expect(document.querySelectorAll(".cm-line span").length).toBeGreaterThan(5);
    expect(screen.getByRole("button", { name: "Fold all" })).toBeInTheDocument();

    rerender(view({ language: "text" }));
    expect(document.querySelectorAll(".cm-line span")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Fold all" })).toBeNull();
    expect(editor().state.doc.toString()).toBe(text);
  });

  it.each<[CodeLanguage, string, string]>([
    ["python", "def tally(rows):\n    # by day\n    return 5000\n", "def"],
    ["javascript", "export const fee = 5000; // lamports\n", "export"],
    ["typescript", "const fee: bigint = 5000n;\n", "const"],
    ["sql", "select wallet from transfers where amount > 5000\n", "select"],
    ["shell", "# run it\nif [ -f a ]; then echo done; fi\n", "if"],
    ["powershell", "if ($a) { Write-Output 'done' }\n", "if"],
    ["html", '<p class="a">done</p>\n', "p"],
    ["css", "a { color: red; }\n", "red"],
    ["yaml", "status: true # reviewed\n", "status"],
    ["toml", "[case]\nopen = true\n", "true"],
    ["rust", "fn main() { let fee = 5000; }\n", "fn"],
  ])("colours %s, and never changes its text", (language, source, word) => {
    render(view({ text: source, language }));
    const coloured = [...document.querySelectorAll(".cm-line span")].map((s) => s.textContent);
    expect(coloured).toContain(word);
    expect(editor().state.doc.toString()).toBe(source);
    // Its outline is JSON's own; the marks beside the lines fold a block where blocks are known.
    expect(screen.queryByRole("button", { name: "Fold all" })).toBeNull();
    expect(document.querySelector(".cm-foldGutter") !== null).toBe(
      ["python", "javascript", "typescript"].includes(language),
    );
  });

  it("shows only the text when it is bare", () => {
    render(view({ bare: true }));

    expect(editor().state.doc.toString()).toBe(text);
    expect(box()).toHaveAccessibleName("a.json");
    expect(document.querySelectorAll(".cm-line span").length).toBeGreaterThan(5);
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(document.querySelector(".cm-gutters")).toBeNull();
  });

  it("folds to the outline, and unfolds, without changing the text", () => {
    render(view());
    fireEvent.click(screen.getByRole("button", { name: "Fold all" }));
    expect(folds()).toBe(2);
    expect(box()).toHaveTextContent("fee");
    expect(box()).not.toHaveTextContent("err");
    expect(editor().state.doc.toString()).toBe(text);

    fireEvent.click(screen.getByRole("button", { name: "Unfold all" }));
    expect(folds()).toBe(0);
  });

  it("can be read from the keyboard and not changed, unless it says so", () => {
    const onChange = vi.fn();
    const { rerender } = render(view({ onChange }));
    expect(box()).toHaveAttribute("aria-readonly", "true");
    expect(box()).toHaveAttribute("tabindex", "0");
    expect(box()).toHaveAttribute("contenteditable", "false");

    rerender(view({ onChange, readOnly: false }));
    expect(box()).toHaveAttribute("contenteditable", "true");
    expect(onChange).not.toHaveBeenCalled();
    act(() => editor().dispatch({ changes: { from: 0, insert: " " } }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(` ${text}`);
  });

  it("follows the text it is given, and doesn't call that an edit", () => {
    const onChange = vi.fn();
    const { rerender } = render(view({ readOnly: false, onChange }));
    rerender(view({ readOnly: false, onChange, text: "[1]" }));

    expect(editor().state.doc.toString()).toBe("[1]");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("says when a file is empty, when it loads, and why it couldn't be read", () => {
    const onRetry = vi.fn();
    const { rerender } = render(view({ text: "" }));
    expect(screen.getByTestId("empty-state")).toHaveTextContent("This file is empty");

    rerender(view({ loading: true }));
    expect(screen.getByTestId("loading-state")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();

    rerender(view({ error: "EACCES", onRetry }));
    expect(screen.getByRole("alert")).toHaveTextContent("EACCES");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("marks the line it is asked for, one at a time, and the last when there are fewer", () => {
    const marked = () =>
      [...document.querySelectorAll(".cm-place")].map((line) => line.textContent);
    const { rerender } = render(view());
    expect(marked()).toEqual([]);
    rerender(view({ place: { line: 2 } }));
    expect(marked()).toEqual(['  "fee": 5000,']);
    rerender(view({ place: { line: 4 } }));
    expect(marked()).toEqual(['  "keys": ["a", "b"]']);
    rerender(view({ place: { line: 900 } }));
    expect(marked()).toEqual([""]);
    expect(editor().state.doc.toString()).toBe(text);
  });

  it("starts an empty file open when it can be edited", () => {
    render(view({ text: "", readOnly: false }));

    expect(box()).toBeInTheDocument();
  });
});

describe("a file in a tab", () => {
  const tab = (id: string, bytes: Uint8Array) => {
    const read = vi.fn(async () => bytes);
    render(
      <TooltipProvider>
        <CodeTab
          item={{ type: "file", id, title: id }}
          index={null}
          read={read}
          onOpen={() => {}}
        />
      </TooltipProvider>,
    );
    return read;
  };

  it("reads it, in the language its name gives", async () => {
    const read = tab("receipts/a.response.json", new TextEncoder().encode(text));
    expect(await screen.findByRole("textbox")).toBeInTheDocument();

    expect(read).toHaveBeenCalledExactlyOnceWith("receipts/a.response.json");
    expect(screen.getByTestId("code-viewer")).toHaveAttribute("data-language", "json");
    expect(languageOf("data/transfers.csv")).toBe("text");
    expect(languageOf("tools/tally.py")).toBe("python");
    expect(languageOf("tools/rpc.MJS")).toBe("javascript");
    expect(languageOf("queries/buyers.sql")).toBe("sql");
    expect(languageOf("tools/run.sh")).toBe("shell");
    expect(languageOf("data/raw/MANIFEST.sha256")).toBe("text");
    expect(languageOf("README")).toBe("text");
    // A name every object has is not a language.
    expect(languageOf("a.constructor")).toBe("text");
    // A note names a block by either.
    expect(["python", "py", "Bash", "sh", "words", ""].map(languageNamed)).toEqual([
      "python",
      "python",
      "shell",
      "shell",
      "text",
      "text",
    ]);
  });

  it("shows what is inside a .gz, and never several files as one", async () => {
    const gzip = async (inside: string) =>
      new Uint8Array(
        await new Response(
          new Response(inside).body?.pipeThrough(new CompressionStream("gzip")),
        ).arrayBuffer(),
      );
    const lines = '{"slot":1}\n{"slot":2}\n';
    tab("data/raw/page.jsonl.gz", await gzip(lines));
    await screen.findByRole("textbox");
    expect(editor().state.doc.toString()).toBe(lines);
    expect(screen.getByTestId("code-viewer")).toHaveAttribute("data-language", "json");
    cleanup();

    tab("data/raw/pages.tar.gz", await gzip(`${"a.json".padEnd(257, "\0")}ustar\0`));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "It is several files packed into one.",
    );
  });

  it("says a file isn't text, and never shows it with holes", async () => {
    tab("shot.png", new Uint8Array([0x89, 0x50, 0xff, 0xfe]));

    expect(await screen.findByRole("alert")).toHaveTextContent("It isn't text (UTF-8).");
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});

/** The rules the skin puts on the page, without the ones CodeMirror brings itself. */
function rules(): string {
  let made: EditorView;
  const text = () =>
    [...document.querySelectorAll("style")].map((style) => style.textContent).join("\n");
  made = new EditorView({ parent: document.body });
  const own = new Set(text().split("\n"));
  made.destroy();
  made = new EditorView({ parent: document.body, extensions: codeSkin() });
  const css = text()
    .split("\n")
    .filter((rule) => !own.has(rule))
    .join("\n");
  made.destroy();
  return css;
}

const cssName = (token: string) =>
  `--${token.replace(/([A-Z]|\d+)/g, (part) => `-${part.toLowerCase()}`)}`;

describe("the CodeMirror skin", () => {
  it("draws with our variables only, all of them real tokens", () => {
    const css = rules();
    const used = [...new Set([...css.matchAll(/var\((--[a-z0-9-]+)\)/g)].map((match) => match[1]))];

    expect(used.length).toBeGreaterThan(20);
    expect(used.filter((name) => !tokenNames.map(cssName).includes(name as string))).toEqual([]);
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
  });

  it("gives every syntax token something to colour", () => {
    const css = rules();
    const syntax = tokenNames.filter((name) => name.startsWith("syntax")).map(cssName);

    expect(syntax.length).toBe(12);
    expect(syntax.filter((name) => !css.includes(`var(${name})`))).toEqual([]);
  });
});
