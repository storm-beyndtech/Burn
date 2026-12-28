import type { parseFrontmatter } from "@burn/case-model";
import { type EditorView, WidgetType } from "@codemirror/view";
import type { ViewerItem } from "../types";

/** Where a click goes: something in the case, a heading of this note, or the web. */
export type Target =
  | { to: "item"; item: ViewerItem }
  | { to: "heading"; heading: string }
  | { to: "web"; url: string };

/** One run of a line: how it looks, what is hidden, and where it goes. */
export type Piece = { from: number; to: number } & (
  | { hide: true; text?: string }
  | { look: string; title?: string }
  | { target: Target }
);

export const linkAttributes = (target: Target): Record<string, string> =>
  target.to === "web"
    ? { href: target.url, target: "_blank", rel: "noopener noreferrer", title: target.url }
    : { role: "link", tabindex: "0", "data-target": JSON.stringify(target) };

const element = (tag: string, className?: string, text?: string) => {
  const made = document.createElement(tag);
  if (className) made.className = className;
  if (text !== undefined) made.textContent = text;
  return made;
};

/** Text with its pieces, for the parts of a note that aren't lines: a table's cells, a property's value. */
export function dressed(text: string, from: number, pieces: readonly Piece[]): Node[] {
  const to = from + text.length;
  const inside = pieces.filter((piece) => piece.from < to && piece.to > from);
  const cuts = [...new Set([from, to, ...inside.flatMap((piece) => [piece.from, piece.to])])]
    .filter((cut) => cut >= from && cut <= to)
    .sort((a, b) => a - b);
  const nodes: Node[] = [];
  let going: Target | undefined;
  let link: HTMLElement | undefined;
  for (let i = 0; i + 1 < cuts.length; i += 1) {
    const start = cuts[i] as number;
    const end = cuts[i + 1] as number;
    const over = inside.filter((piece) => piece.from <= start && piece.to >= end);
    const hidden = over.find((piece) => "hide" in piece);
    const instead = hidden && "text" in hidden && start === hidden.from ? hidden.text : undefined;
    if (hidden && instead === undefined) continue;
    const words = instead ?? text.slice(start - from, end - from);
    const looks = over.flatMap((piece) => ("look" in piece ? [piece.look] : []));
    const run = looks.length
      ? element("span", looks.join(" "), words)
      : document.createTextNode(words);
    const [target] = over.flatMap((piece) => ("target" in piece ? [piece.target] : []));
    if (target && target !== going) {
      link = element("a", "md-link");
      for (const [name, value] of Object.entries(linkAttributes(target))) {
        link.setAttribute(name, value);
      }
      nodes.push(link);
    }
    going = target;
    if (target && link) link.append(run);
    else nodes.push(run);
  }
  return nodes;
}

export type Row = { line: number; cells: Node[][] };

/** A Markdown table as a table. It scrolls sideways by itself, so a wide one never widens the note. */
export class TableWidget extends WidgetType {
  constructor(
    readonly key: string,
    readonly rows: () => Row[],
    readonly aligned: readonly string[],
    readonly place: number | undefined,
  ) {
    super();
  }
  override eq(other: TableWidget) {
    return this.key === other.key && this.place === other.place;
  }
  toDOM() {
    const box = element("div", "md-table");
    const table = element("table");
    this.rows().forEach((row, at) => {
      const line = element("tr");
      if (row.line === this.place) line.className = "cm-place";
      row.cells.forEach((nodes, column) => {
        const cell = element(at === 0 ? "th" : "td");
        const side = this.aligned[column];
        if (side) cell.dataset.align = side;
        cell.append(...nodes);
        line.append(cell);
      });
      table.append(line);
    });
    box.append(table);
    return box;
  }
  /** Links in it are the note's to handle. */
  override ignoreEvent() {
    return false;
  }
}

/** How many properties show before the rest are asked for. */
const SHOWN = 7;

/** The note's properties: what the file says about itself, before its words. */
export class PropertiesWidget extends WidgetType {
  constructor(
    readonly key: string,
    readonly fields: ReturnType<typeof parseFrontmatter>["fields"],
    readonly value: (text: string) => Node[],
    readonly place: number | undefined,
  ) {
    super();
  }
  override eq(other: PropertiesWidget) {
    return this.key === other.key && this.place === other.place;
  }
  toDOM(view: EditorView) {
    const box = element("div", "md-properties");
    const list = element("dl");
    const late: HTMLElement[] = [];
    let wanted = false;
    [...this.fields].forEach(([name, field], at) => {
      const row = element("div", "md-property");
      const here =
        field.line === this.place || field.entries.some(({ line }) => line === this.place);
      if (here) row.classList.add("cm-place");
      const values = element("dd");
      field.entries.forEach((entry, i) => {
        if (i > 0) values.append(", ");
        values.append(...this.value(entry.value));
      });
      if (field.entries.length === 0) values.append("–");
      row.append(element("dt", undefined, name.replaceAll("_", " ")), values);
      list.append(row);
      if (at >= SHOWN) {
        late.push(row);
        wanted ||= here;
      }
    });
    box.append(list);
    if (late.length > 1) {
      const more = element("button", "md-more") as HTMLButtonElement;
      more.type = "button";
      const show = (open: boolean) => {
        for (const row of late) row.hidden = !open;
        more.textContent = open ? "Show fewer" : `${late.length} more`;
        more.setAttribute("aria-expanded", String(open));
      };
      show(wanted);
      more.addEventListener("click", () => {
        show(more.getAttribute("aria-expanded") !== "true");
        view.requestMeasure();
      });
      box.append(more);
    }
    return box;
  }
  override ignoreEvent() {
    return false;
  }
}

/** A mark that stands where the file has punctuation: a bullet, a checkbox, a callout's name. */
export class MarkWidget extends WidgetType {
  constructor(
    readonly className: string,
    readonly text: string,
    /** What a drawn mark says to a screen reader, and whether a claim has no receipt. */
    readonly more: { label?: string; gap?: boolean } = {},
  ) {
    super();
  }
  override eq({ className, text, more }: MarkWidget) {
    return (
      this.className === className &&
      this.text === text &&
      this.more.label === more.label &&
      this.more.gap === more.gap
    );
  }
  toDOM() {
    const mark = element("span", this.className, this.text);
    if (this.more.gap) mark.append(" · ", element("span", "md-unproven", "no receipt"));
    if (this.more.label !== undefined) {
      mark.setAttribute("role", "img");
      mark.setAttribute("aria-label", this.more.label);
    }
    return mark;
  }
}
