import { GFM, parser } from "@lezer/markdown";
import { callout, cards, code, drawn, keyed, pressed, state, tabs } from "./components.ts";
import { safe, slug } from "./html.ts";
import { BASE, links } from "./links.ts";

export interface Heading {
  level: number;
  id: string;
  text: string;
}
export interface Rendered {
  html: string;
  headings: readonly Heading[];
}

type Node = NonNullable<ReturnType<ReturnType<typeof markdown.parse>["topNode"]["getChild"]>>;
const markdown = parser.configure(GFM);

/** Marks that say how the text is written. They are never shown. */
const MARKS =
  /^(?:HeaderMark|QuoteMark|ListMark|EmphasisMark|CodeMark|LinkMark|StrikethroughMark)$/;

const childrenOf = (node: Node): Node[] => {
  const all: Node[] = [];
  for (let each = node.firstChild; each; each = each.nextSibling) all.push(each);
  return all;
};

/** Where a link goes: `/docs/…` is a page of this site, and `repo:` a file of the repository. */
export const address = (to: string) =>
  to.startsWith("repo:")
    ? `${links.github}/blob/main/${to.slice("repo:".length)}`
    : to.startsWith("/")
      ? `${BASE}${to}`
      : to;

/**
 * Markdown to HTML, for the site's own pages. HTML in the text is shown as text, never as HTML, and
 * anything this doesn't know stops the build instead of going missing.
 */
export function render(page: string): Rendered {
  const headings: Heading[] = [];
  let groups = 0;

  /** `:::tabs` and `:::cards` hold Markdown of their own, so they are taken out before the parser. */
  const whole = (body: string): string =>
    body
      .split(/^(:::(?:tabs|cards)\n[\s\S]*?\n:::)$/m)
      .map((part, at) => {
        // Every second part is a block the pattern closed. Any other block is open.
        if (at % 2 === 0) {
          if (/^:::/m.test(part)) throw new Error("a block that is opened and never closed");
          return written(part, headings);
        }
        if (part.startsWith(":::tabs")) {
          const all = part
            .slice(":::tabs\n".length, -"\n:::".length)
            .split(/^::tab /m)
            .slice(1);
          return tabs(
            ++groups,
            all.map((each) => {
              const end = each.indexOf("\n");
              return { name: each.slice(0, end), html: whole(each.slice(end)) };
            }),
          );
        }
        return cards(
          part
            .split("\n")
            .slice(1, -1)
            .filter(Boolean)
            .map((line) => {
              const [, title = "", to = "", text = ""] =
                /^- \[(.+?)\]\((.+?)\) (.+)$/.exec(line) ?? [];
              if (!title) throw new Error(`a card that isn't one: ${line}`);
              return { title, to: address(to), text };
            }),
        );
      })
      .join("\n");

  return { html: whole(page), headings };
}

function written(source: string, headings: Heading[]): string {
  const text = (from: number, to: number) => source.slice(from, to);

  const inline = (node: Node): string => {
    let out = "";
    let at = node.from;
    for (const each of childrenOf(node)) {
      out += safe(text(at, each.from));
      if (!MARKS.test(each.name)) out += piece(each);
      at = each.to;
    }
    return out + safe(text(at, node.to));
  };

  const piece = (node: Node): string => {
    const raw = text(node.from, node.to);
    switch (node.name) {
      case "Emphasis":
        return `<em>${inline(node)}</em>`;
      case "StrongEmphasis":
        return `<strong>${inline(node)}</strong>`;
      case "Strikethrough":
        return `<s>${inline(node)}</s>`;
      case "InlineCode":
        return `<code>${inline(node)}</code>`;
      case "HardBreak":
        return "<br>";
      case "Escape":
        return safe(raw.slice(1));
      case "Entity":
        return raw;
      case "HTMLTag":
        return safe(raw);
      case "URL":
      case "Autolink": {
        const to = raw.replace(/^<|>$/g, "");
        return `<a href="${safe(to)}">${safe(to)}</a>`;
      }
      case "Link": {
        const url = node.getChild("URL");
        if (!url) return safe(raw);
        const marks = node.getChildren("LinkMark");
        const [open, close] = marks;
        if (!open || !close) throw new Error(`a link that isn't one: ${raw}`);
        let label = "";
        let at = open.to;
        for (const each of childrenOf(node)) {
          if (each.from < open.to || each.to > close.from) continue;
          label += safe(text(at, each.from)) + piece(each);
          at = each.to;
        }
        label += safe(text(at, close.from));
        return `<a href="${safe(address(text(url.from, url.to)))}">${label}</a>`;
      }
      default:
        throw new Error(`Markdown the site can't draw: ${node.name} in "${raw.slice(0, 60)}"`);
    }
  };

  const blocks = (nodes: readonly Node[]) => nodes.map(block).join("\n");

  const item = (node: Node) => {
    const parts = childrenOf(node).filter((each) => !MARKS.test(each.name));
    const [only] = parts;
    // A line of its own needs no paragraph round it.
    return `<li>${parts.length === 1 && only?.name === "Paragraph" ? pressed(inline(only)) : blocks(parts)}</li>`;
  };

  /** The parser leaves an empty cell out, so what stands between two bars is counted, not the cells. */
  const cells = (row: Node, tag: "th" | "td", heads: readonly string[]) => {
    const all: string[] = [];
    let held = "";
    for (const each of childrenOf(row)) {
      if (each.name === "TableCell") {
        const head = heads[all.length];
        const body = drawn(inline(each));
        held = head === "Key" ? keyed(body) : head === "State" ? state(body) : pressed(body);
      } else if (each.from > row.from) {
        all.push(`<${tag}${tag === "th" ? ' scope="col"' : ""}>${held}</${tag}>`);
        held = "";
      }
    }
    return all.join("");
  };

  const block = (node: Node): string => {
    const heading = /^ATXHeading(\d)$/.exec(node.name);
    if (heading) {
      const level = Number(heading[1]);
      const body = inline(node).trim();
      const plain = body
        .replace(/<[^>]+>/g, "")
        .replaceAll("&amp;", "&")
        .replaceAll("&quot;", '"');
      const id = slug(plain);
      if (headings.some((each) => each.id === id)) throw new Error(`two headings called ${id}`);
      headings.push({ level, id, text: plain });
      return `<h${level} id="${id}"><a href="#${id}">${body}</a></h${level}>`;
    }
    switch (node.name) {
      case "Paragraph":
        return `<p>${pressed(inline(node))}</p>`;
      case "BulletList":
        return `<ul>${childrenOf(node).map(item).join("")}</ul>`;
      case "OrderedList":
        return `<ol class="steps">${childrenOf(node).map(item).join("")}</ol>`;
      case "Blockquote": {
        // `> [!warning] …` is a callout. Any other quote is words to say, as they are said.
        const raw = text(node.from, node.to).replace(/^> ?/gm, "");
        const [mark = "", kind] = /^\[!(\w+)\] /.exec(raw) ?? [];
        return kind
          ? callout(kind, written(raw.slice(mark.length), headings))
          : `<blockquote>${written(raw, headings)}</blockquote>`;
      }
      case "HorizontalRule":
        return "<hr>";
      case "FencedCode": {
        const info = node.getChild("CodeInfo");
        const body = node
          .getChildren("CodeText")
          .map((each) => text(each.from, each.to))
          .join("");
        return code(body, info ? text(info.from, info.to) : "text");
      }
      case "Table": {
        const [head] = node.getChildren("TableHeader");
        if (!head) throw new Error("a table with no header");
        const heads = head.getChildren("TableCell").map((each) => text(each.from, each.to).trim());
        const rows = node
          .getChildren("TableRow")
          .map((row) => `<tr>${cells(row, "td", heads)}</tr>`);
        return `<div class="table" tabindex="0"><table><thead><tr>${cells(head, "th", [])}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
      }
      case "HTMLBlock":
        return `<p>${safe(text(node.from, node.to))}</p>`;
      default:
        throw new Error(`Markdown the site can't draw: ${node.name}`);
    }
  };

  return blocks(childrenOf(markdown.parse(source).topNode));
}

/** `key: value` lines between two `---`, then the page. */
export function split(file: string): { fields: Readonly<Record<string, string>>; body: string } {
  const [, head, body] = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(file) ?? [];
  if (head === undefined || body === undefined) throw new Error("a page needs a title above it");
  const fields = Object.fromEntries(
    head.split(/\r?\n/).map((line) => {
      const at = line.indexOf(":");
      return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
    }),
  );
  return { fields, body: body.replaceAll("\r\n", "\n") };
}
