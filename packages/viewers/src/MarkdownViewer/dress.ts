import { type ClaimBlock, parseClaimBlocks, parseFrontmatter } from "@burn/case-model";
import { highlightingFor } from "@codemirror/language";
import type { EditorState, Range } from "@codemirror/state";
import { Decoration, type DecorationSet } from "@codemirror/view";
import type { SyntaxNode } from "@lezer/common";
import { highlightTree, type Tag } from "@lezer/highlight";
import { GFM, type MarkdownConfig, parser } from "@lezer/markdown";
import { grammarOf, languageNamed } from "../CodeViewer/languages";
import type { CaseLinks } from "../links";
import {
  dressed,
  linkAttributes,
  MarkWidget,
  type Piece,
  PropertiesWidget,
  type Row,
  TableWidget,
  type Target,
} from "./blocks";

const WIKILINK = /^\[\[([^[\]\n]+)\]\]/;

/** `[[name]]`, read before an ordinary link would take its inner brackets. */
const wikilinks: MarkdownConfig = {
  defineNodes: ["WikiLink"],
  parseInline: [
    {
      name: "WikiLink",
      before: "Link",
      parse(cx, next, pos) {
        if (next !== 91 || cx.char(pos + 1) !== 91) return -1;
        const match = WIKILINK.exec(cx.slice(pos, cx.end));
        return match ? cx.addElement(cx.elt("WikiLink", pos, pos + match[0].length)) : -1;
      },
    },
  ],
};
const notes = parser.configure([GFM, wikilinks]);

const LOOKS: Record<string, string> = {
  Emphasis: "md-em",
  StrongEmphasis: "md-strong",
  Strikethrough: "md-strike",
  InlineCode: "md-code",
  Comment: "md-aside",
  CommentBlock: "md-aside",
  HTMLTag: "md-aside",
  HTMLBlock: "md-aside",
};
const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&nbsp;": "\u00a0",
};
/** A link this short stays on one line. */
const WHOLE = 24;
const HEADING = /^(?:ATX|Setext)Heading(\d)$/;
const CALLOUT = /^\[!([a-z]+)(?: [^\]]*)?\][+-]?[ \t]*/i;

/** A link's address as a target: the web, a heading of this note, or a file beside it. */
export function targetOf(url: string, path: string): Target | null {
  if (/^(?:https?:\/\/|mailto:)/i.test(url)) return { to: "web", url };
  if (/^www\./i.test(url)) return { to: "web", url: `https://${url}` };
  // Anything else with a scheme (`javascript:`, `file:`) is left as text.
  if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith("//")) return null;
  let plain = url;
  try {
    plain = decodeURIComponent(url);
  } catch {
    // It has a `%` of its own, so it is the name as written.
  }
  const [file = "", heading] = plain.split("#");
  if (!file) return heading ? { to: "heading", heading } : null;
  const parts = file.startsWith("/") ? [] : path.split("/").slice(0, -1);
  for (const part of file.split("/")) {
    if (part === "..") {
      if (parts.pop() === undefined) return null; // outside the case
    } else if (part && part !== ".") parts.push(part);
  }
  const id = parts.join("/");
  return id ? { to: "item", item: { type: "file", id, title: parts.at(-1) as string } } : null;
}

export type Heading = { depth: number; text: string; from: number };

const bare = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
/** The heading a link names: by its words, or as the web writes them (`#how-it-was-funded`). */
export const headingNamed = (headings: readonly Heading[], name: string) =>
  headings.find(({ text }) => bare(text) === bare(name));

/** How a claim says what it is, in words. The tier is never only a line. */
const claimWords = ({ tier, confidence }: ClaimBlock) => `Claim · ${tier} · ${confidence}`;

/** Shorter than this, a line was ended on purpose. */
const WRAPPED = 50;
/** A line edited after it was wrapped can end this much short of the others. */
const SLACK = 0.15;
/** `Address: …` over `Chain: …` is a list of facts, however long each is. */
const LABEL = /^[*_`]*\p{L}[\p{L}\p{N} _-]{0,30}:/u;

/**
 * Whether a paragraph's line breaks are only its writer's editor wrapping at a width: each line ends
 * where the next word would have passed the longest one. Any other break was meant, and stays.
 */
export function wrappedByHand(lines: readonly string[]): boolean {
  const width = Math.max(...lines.map((line) => line.length));
  return (
    width >= WRAPPED &&
    lines.slice(1).every((line, i) => {
      const before = lines[i] as string;
      const word = /^\S*/.exec(line)?.[0].length ?? 0;
      return (
        !(LABEL.test(line) && LABEL.test(before)) &&
        !/(?: {2}|\\)$/.test(before) &&
        before.length + 1 + word > width * (1 - SLACK)
      );
    })
  );
}

export type Dress = {
  path: string;
  /** Null while the case's index loads: links are plain until then, and none is called missing. */
  links: CaseLinks | null;
  /** A text file has no marks to hide: only what it names is a link. */
  plain?: boolean;
  /** The line to mark, counted from 1. */
  place: number | undefined;
};

/** A note's text as decorations: every character stays in the document, and only its look changes. */
export function dress(state: EditorState, { path, links, plain = false, place }: Dress) {
  const { doc } = state;
  const text = doc.toString();
  const { fields, bodyLine } = parseFrontmatter(plain ? "" : text);
  const start = bodyLine > doc.lines ? doc.length : doc.line(bodyLine).from;
  const out: Range<Decoration>[] = [];
  const pieces: Piece[] = [];
  const headings: Heading[] = [];
  /** Spans drawn as one block, whose pieces are inside it. */
  const blocks: { from: number; to: number }[] = [];
  const looks = new Map<number, { look: Set<string>; depth: number; level?: number }>();

  const dressLine = (from: number, look: string) => {
    const line = looks.get(from) ?? { look: new Set<string>(), depth: 0 };
    line.look.add(look);
    looks.set(from, line);
    return line;
  };
  const eachLine = (from: number, to: number, run: (from: number, to: number) => void) => {
    for (let at = doc.lineAt(from); ; at = doc.line(at.number + 1)) {
      run(at.from, at.to);
      if (at.to >= to || at.number === doc.lines) return;
    }
  };
  const hide = (from: number, to: number, shown?: string) =>
    pieces.push({ from, to, hide: true, ...(shown !== undefined && { text: shown }) });
  const mark = (from: number, to: number, widget: MarkWidget) =>
    out.push(Decoration.replace({ widget }).range(from, to));
  /** To the end of the spaces after `to`, on the same line. */
  const pastSpaces = (to: number) =>
    to + (/^[ \t]*/.exec(text.slice(to, to + 80))?.[0].length ?? 0);

  const wikilink = (from: number, to: number) => {
    const inner = text.slice(from + 2, to - 2).replaceAll("\\|", "|");
    const bar = inner.indexOf("|");
    const [name = "", ...rest] = (bar === -1 ? inner : inner.slice(0, bar)).split("#");
    const written = text.slice(from + 2, to - 2);
    const alias = bar === -1 ? -1 : written.indexOf("|") + 1;
    hide(from, from + 2 + Math.max(alias, 0));
    hide(to - 2, to);
    if (!name.trim()) {
      const heading = rest.join("#").trim();
      if (heading) pieces.push({ from, to, target: { to: "heading", heading } });
      return;
    }
    if (!links) return;
    const item = links.linked(name.trim());
    if (item) pieces.push({ from, to, target: { to: "item", item } });
    else pieces.push({ from, to, look: "md-missing", title: "Nothing in the case has this name" });
  };

  /** The addresses `[words][name]` links use, by name. */
  const references = new Map<string, string>();
  const link = (node: SyntaxNode) => {
    const marks = node.getChildren("LinkMark");
    const [open, close] = marks;
    if (!open || !close) return;
    const words = text.slice(open.to, close.from);
    const url = node.getChild("URL");
    const label = node.getChild("LinkLabel");
    const name = label ? text.slice(label.from + 1, label.to - 1) || words : words;
    const address = url
      ? text.slice(url.from, url.to).replace(/^<|>$/g, "")
      : references.get(name.toLowerCase());
    // `[x]` on its own is only brackets.
    const target = address === undefined ? null : targetOf(address, path);
    if (!target) return;
    const picture = node.name === "Image";
    if (words) {
      hide(node.from, open.to);
      hide(close.from, node.to);
    } else hide(node.from, node.to, picture ? "picture" : address);
    pieces.push({ from: node.from, to: node.to, target });
  };

  const table = (node: SyntaxNode) => {
    const from = doc.lineAt(node.from).from;
    const to = doc.lineAt(node.to).to;
    blocks.push({ from, to });
    const [rule] = node.getChildren("TableDelimiter");
    const aligned = (rule ? text.slice(rule.from, rule.to) : "")
      .replace(/^\s*\||\|\s*$/g, "")
      .split("|")
      .map((cell) => (/-:\s*$/.test(cell) ? (/^\s*:/.test(cell) ? "center" : "end") : ""));
    const rows = () =>
      [...node.getChildren("TableHeader"), ...node.getChildren("TableRow")].map((row): Row => {
        const cells: Node[][] = [];
        // An empty cell has no node of its own, so a cell's place is counted by the bars before it.
        let column = text[row.from] === "|" ? -1 : 0;
        for (let each = row.firstChild; each; each = each.nextSibling) {
          if (each.name === "TableDelimiter") column += 1;
          else if (each.name === "TableCell") {
            while (cells.length < column) cells.push([]);
            cells[column] = dressed(text.slice(each.from, each.to), each.from, pieces);
          }
        }
        while (cells.length < aligned.length) cells.push([]);
        return { line: doc.lineAt(row.from).number, cells };
      });
    const widget = new TableWidget(text.slice(from, to), rows, aligned, place);
    out.push(Decoration.replace({ widget, block: true }).range(from, to));
  };

  const code = (node: SyntaxNode) => {
    const body = node.getChildren("CodeText");
    const [first, last] = [body[0], body.at(-1)];
    const fenced = node.name === "FencedCode";
    eachLine(node.from, node.to, (from) => dressLine(from, "md-block"));
    dressLine(doc.lineAt(node.from).from, "md-block-start");
    dressLine(doc.lineAt(node.to).from, "md-block-end");
    if (fenced) {
      const info = node.getChild("CodeInfo");
      const [open, close] = node.getChildren("CodeMark");
      if (open) hide(open.from, open.to);
      if (info) pieces.push({ from: info.from, to: info.to, look: "md-aside" });
      if (close) {
        dressLine(doc.lineAt(close.from).from, "md-blank");
        hide(close.from, close.to);
      }
      const grammar = info && grammarOf(languageNamed(text.slice(info.from, info.to)));
      if (!first || !last || !grammar) return;
      const tree = grammar.parser.parse(text.slice(first.from, last.to));
      const style = (tags: readonly Tag[]) => highlightingFor(state, tags);
      highlightTree(tree, { style }, (from, to, look) =>
        pieces.push({ from: first.from + from, to: first.from + to, look }),
      );
    }
  };

  const list = (item: SyntaxNode) => {
    let depth = 0;
    for (let up = item.parent; up; up = up.parent) if (up.name === "ListItem") depth += 1;
    const own = item.getChild("ListMark");
    if (!own) return;
    eachLine(item.from, item.to, (from) => {
      const line = dressLine(from, "md-item");
      line.depth = depth;
      const indent = /^[ \t]+/.exec(text.slice(from, from + 80));
      if (indent && !looks.get(from)?.look.has("md-block")) hide(from, from + indent[0].length);
    });
    const task = item.getChild("Task")?.getChild("TaskMarker");
    if (task) {
      const done = /x/i.test(text.slice(task.from, task.to));
      const widget = new MarkWidget(`md-mark md-task${done ? " md-done" : ""}`, "", {
        label: done ? "Done" : "To do",
      });
      mark(own.from, pastSpaces(task.to), widget);
      return;
    }
    const shown = item.parent?.name === "OrderedList" ? text.slice(own.from, own.to) : "•";
    mark(own.from, pastSpaces(own.to), new MarkWidget("md-mark", shown));
  };

  const claims = new Map(
    parseClaimBlocks(text.slice(start), bodyLine).map((claim) => [claim.line, claim]),
  );
  const quote = (node: SyntaxNode) => {
    if (node.parent?.name === "Blockquote") return;
    const inside = node.getChild("Paragraph");
    const line = doc.lineAt(node.from);
    const claim = claims.get(line.number);
    const kind = inside && CALLOUT.exec(text.slice(inside.from, line.to));
    const look = claim ? `md-callout md-claim-${claim.tier}` : kind ? "md-callout" : "md-quote";
    eachLine(node.from, node.to, (from) => dressLine(from, look));
    if (!inside || !kind) return;
    const name = kind[1] as string;
    const words = claim ? claimWords(claim) : `${name[0]?.toUpperCase()}${name.slice(1)}`;
    mark(
      inside.from,
      inside.from + kind[0].length,
      new MarkWidget("md-kind", words, { gap: claim?.links.length === 0 }),
    );
    if (claim?.blockId) {
      const last = doc.line(claim.endLine);
      hide(last.from + last.text.lastIndexOf(`^${claim.blockId}`), last.to);
    }
  };

  // The properties are blanked, not cut, so the tree counts from the file's start.
  const tree = notes.parse(
    plain ? "" : text.slice(0, start).replace(/[^\n]/g, " ") + text.slice(start),
  );
  tree.iterate({
    enter: ({ name, node }) => {
      if (name !== "LinkReference") return;
      const label = node.getChild("LinkLabel");
      const url = node.getChild("URL");
      if (!label || !url) return;
      references.set(
        text.slice(label.from + 1, label.to - 1).toLowerCase(),
        text.slice(url.from, url.to),
      );
    },
  });

  /** The start of a line that goes on from the one before: its indent, and a quote's marks. */
  const LEAD = /^(?:[ \t]*>)*[ \t]*/;
  let marked = place;
  const join = (from: number, to: number) => {
    const first = doc.lineAt(from).number;
    const last = doc.lineAt(to).number;
    if (first === last) return;
    const starts: number[] = [from];
    for (let number = first + 1; number <= last; number += 1) {
      const line = doc.line(number);
      starts.push(line.from + (LEAD.exec(line.text)?.[0].length ?? 0));
    }
    const words = starts.map((at) => text.slice(at, Math.min(doc.lineAt(at).to, to)));
    if (!wrappedByHand(words)) return;
    if (place !== undefined && place > first && place <= last) marked = first;
    for (const at of starts.slice(1))
      mark(doc.lineAt(at).from - 1, at, new MarkWidget("md-join", " "));
  };

  const tables: SyntaxNode[] = [];
  tree.iterate({
    enter: ({ name, from, to, node }) => {
      const depth = HEADING.exec(name)?.[1];
      if (depth) {
        headings.push({ depth: Number(depth), text: text.slice(from, to), from });
        dressLine(doc.lineAt(from).from, `md-h${depth}`).level = Number(depth);
      }
      const look = LOOKS[name];
      if (look) pieces.push({ from, to, look });
      switch (name) {
        case "HeaderMark":
          if (from === doc.lineAt(from).from && node.parent?.name.startsWith("Setext")) {
            dressLine(from, "md-blank");
            hide(from, to);
          } else if (node.prevSibling) hide(from, to);
          else hide(from, pastSpaces(to));
          return;
        case "EmphasisMark":
        case "StrikethroughMark":
          hide(from, to);
          return;
        case "CodeMark":
          if (node.parent?.name === "InlineCode") hide(from, to);
          return;
        case "InlineCode": {
          const inner = text.slice(from, to).replace(/^`+ ?| ?`+$/g, "");
          // A link in backticks is how many cases write one, and the index reads it as a mention.
          const written = WIKILINK.exec(inner);
          const name = written?.[0] === inner ? (written[1] as string).split(/[|#]/)[0] : undefined;
          const item = name === undefined ? links?.named(inner) : links?.linked(name.trim());
          if (item && name !== undefined) {
            const at = text.indexOf("[[", from);
            hide(at, at + 2 + Math.max(0, inner.slice(2).lastIndexOf("|") + 1));
            hide(at + inner.length - 2, at + inner.length);
          }
          if (item) pieces.push({ from, to, target: { to: "item", item } });
          return;
        }
        case "Escape":
          hide(from, from + 1);
          return;
        case "Entity": {
          const shown = ENTITIES[text.slice(from, to)];
          if (shown) hide(from, to, shown);
          return;
        }
        case "HTMLTag":
          if (node.parent?.name === "TableCell" && /^<br ?\/?>$/i.test(text.slice(from, to))) {
            hide(from, to, "\n");
          }
          return;
        case "WikiLink":
          wikilink(from, to);
          return false;
        case "Link":
        case "Image":
          link(node);
          return;
        case "Autolink":
          hide(from, from + 1);
          hide(to - 1, to);
          return;
        case "URL": {
          if (/^(?:Link|Image|LinkReference)$/.test(node.parent?.name ?? "")) return;
          const url = text.slice(from, to);
          const target = targetOf(/^[^:/]+@/.test(url) ? `mailto:${url}` : url, path);
          if (target?.to === "web") pieces.push({ from, to, target });
          return;
        }
        case "QuoteMark":
          hide(from, pastSpaces(to));
          return;
        case "HorizontalRule":
          dressLine(doc.lineAt(from).from, "md-rule");
          hide(from, to);
          return false;
        case "Blockquote":
          quote(node);
          return;
        case "Paragraph":
        case "Task":
          join(from, to);
          return;
        case "ListItem":
          list(node);
          return;
        case "FencedCode":
        case "CodeBlock":
          code(node);
          return false;
        case "Table":
          tables.push(node);
          return;
      }
    },
  });
  // Their cells take the pieces found inside them, so they come last.
  for (const each of tables) table(each);

  if (plain && links) {
    // Only what can't be an ordinary word: an address, a signature, or a record's id.
    for (const { 0: word, index } of text.matchAll(
      /[\p{L}\p{N}][\p{L}\p{N}:/._-]*[\p{L}\p{N}]/gu,
    )) {
      const item = links.named(word);
      if (item) pieces.push({ from: index, to: index + word.length, target: { to: "item", item } });
    }
  }

  if (fields.size > 0) {
    const value = (words: string) => {
      const found: Piece[] = [];
      for (const match of words.matchAll(/\[\[([^[\]\n]+)\]\]/g)) {
        const [name = "", alias] = (match[1] as string).split("|");
        const from = match.index;
        const to = from + match[0].length;
        found.push({ from, to, hide: true, text: (alias ?? name).trim() });
        const item = links?.linked((name.split("#")[0] as string).trim());
        if (item) found.push({ from, to, target: { to: "item", item } });
        else if (links) found.push({ from, to, look: "md-missing" });
      }
      if (found.length === 0) {
        const whole = { from: 0, to: words.length };
        const item = links?.named(words);
        const web = /^https?:\/\/\S+$/i.test(words);
        if (item) found.push({ ...whole, target: { to: "item", item } });
        else if (web) found.push({ ...whole, target: { to: "web", url: words } });
        // An address or a hash reads as one, though nothing in the case has it.
        if (/^[A-Za-z0-9]{32,}$/.test(words)) found.push({ ...whole, look: "md-key" });
      }
      return dressed(words, 0, found);
    };
    const end = doc.line(bodyLine - 1).to;
    const widget = new PropertiesWidget(text.slice(0, end), fields, value, place);
    blocks.push({ from: 0, to: end });
    out.push(Decoration.replace({ widget, block: true }).range(0, end));
  }

  const inBlock = (from: number, to: number) =>
    blocks.some((block) => from >= block.from && to <= block.to);
  for (const piece of pieces) {
    const { from, to } = piece;
    if (from >= to || inBlock(from, to)) continue;
    if ("target" in piece) {
      const attributes = linkAttributes(piece.target);
      const look = to - from <= WHOLE ? "md-link md-whole" : "md-link";
      out.push(Decoration.mark({ tagName: "a", class: look, attributes }).range(from, to));
    } else if ("look" in piece) {
      const attributes = piece.title === undefined ? {} : { title: piece.title };
      out.push(Decoration.mark({ class: piece.look, attributes }).range(from, to));
    } else if (piece.text === undefined) out.push(Decoration.replace({}).range(from, to));
    else mark(from, to, new MarkWidget("md-shown", piece.text));
  }

  for (let number = bodyLine; number <= doc.lines; number += 1) {
    const line = doc.line(number);
    if (inBlock(line.from, line.to)) continue;
    const { look = new Set<string>(), depth = 0, level } = looks.get(line.from) ?? {};
    if (!line.text.trim() && !look.has("md-block")) look.add("md-blank");
    if (number === marked) look.add("cm-place");
    if (look.size === 0) continue;
    out.push(
      Decoration.line({
        class: [...look].join(" "),
        attributes: {
          ...(look.has("md-item") && { style: `--md-depth: ${depth}` }),
          ...(level !== undefined && { role: "heading", "aria-level": String(level) }),
        },
      }).range(line.from),
    );
  }
  return { decorations: Decoration.set(out, true) as DecorationSet, headings };
}
