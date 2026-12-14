/**
 * YAML frontmatter as case vaults write it: `key: value` lines between `---` fences, where a value
 * is a quoted string, a list (inline, `[a, "b"]`, or a block of `- item` lines under the key), a
 * number or bare text. Other nested YAML isn't read. Each field keeps its line, and each list item
 * its own, so edges can point at them.
 */
export interface FrontmatterItem {
  value: string;
  line: number;
  column: number;
}

export interface FrontmatterField {
  value: string | number | string[];
  line: number;
  column: number;
  /** A list's items with their positions; a single value is one item at the field's position. */
  entries: FrontmatterItem[];
}

export interface Frontmatter {
  fields: Map<string, FrontmatterField>;
  /** The first line after the closing fence; 1 when there's no frontmatter. */
  bodyLine: number;
}

function scalar(raw: string): string | number {
  const text = raw.trim();
  if (/^".*"$/.test(text)) {
    try {
      return JSON.parse(text) as string;
    } catch {
      return text.slice(1, -1);
    }
  }
  if (/^'.*'$/.test(text)) return text.slice(1, -1).replaceAll("''", "'");
  if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(text)) return Number(text);
  return text;
}

/** A scalar as text, with a number kept as written (`0.918524820`, not `0.91852482`). */
const asWritten = (raw: string) => {
  const value = scalar(raw);
  return typeof value === "number" ? raw.trim() : value.trim();
};

/** An inline list's items, each with its column in the line (`offset` is where `raw` starts). */
function list(raw: string, line: number, offset: number): FrontmatterItem[] {
  const start = raw.indexOf("[") + 1;
  const inner = raw.slice(start, raw.lastIndexOf("]"));
  const items: FrontmatterItem[] = [];
  for (const match of inner.matchAll(/\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)'|([^,]+))/g)) {
    const item =
      match[1] !== undefined
        ? scalar(`"${match[1]}"`)
        : match[2] !== undefined
          ? match[2]
          : match[3];
    const text = String(item ?? "").trim();
    const lead = match[0].length - match[0].trimStart().length + (match.index ?? 0);
    if (text) items.push({ value: text, line, column: offset + start + lead + 1 });
  }
  return items;
}

export function parseFrontmatter(text: string): Frontmatter {
  const lines = text.split("\n").map((line) => (line.endsWith("\r") ? line.slice(0, -1) : line));
  const fields = new Map<string, FrontmatterField>();
  if (lines[0] !== "---") return { fields, bodyLine: 1 };
  const close = lines.indexOf("---", 1);
  if (close === -1) return { fields, bodyLine: 1 };
  for (let index = 1; index < close; index++) {
    const match = /^([A-Za-z_][\w-]*):[ \t]*(.*)$/.exec(lines[index] ?? "");
    if (!match) continue;
    const key = match[1] ?? "";
    const raw = match[2] ?? "";
    const line = index + 1;
    const column = key.length + 3;
    if (/^\[.*\]$/.test(raw.trim())) {
      const entries = list(raw, line, column - 1);
      fields.set(key, { value: entries.map((item) => item.value), line, column, entries });
      continue;
    }
    if (!raw.trim()) {
      // A block list: `- item` lines indented under the key.
      const entries: FrontmatterItem[] = [];
      while (index + 1 < close) {
        const item = /^(\s*-\s+)(.*)$/.exec(lines[index + 1] ?? "");
        if (!item) break;
        index++;
        const value = asWritten(item[2] ?? "");
        if (value) entries.push({ value, line: index + 1, column: (item[1] ?? "").length + 1 });
      }
      if (entries.length) {
        fields.set(key, { value: entries.map((item) => item.value), line, column, entries });
        continue;
      }
    }
    const value = scalar(raw);
    const entry = { value: asWritten(raw), line, column };
    fields.set(key, { value, line, column, entries: entry.value ? [entry] : [] });
  }
  return { fields, bodyLine: close + 2 };
}

/** A field as text, or undefined. */
export const text = (field: FrontmatterField | undefined) =>
  typeof field?.value === "string" && field.value.trim() ? field.value : undefined;

/** A field as a list; a single value counts as a one-item list. */
export const items = (field: FrontmatterField | undefined) =>
  field === undefined ? [] : Array.isArray(field.value) ? field.value : [String(field.value)];
