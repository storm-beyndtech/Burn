/**
 * YAML frontmatter as case vaults write it: `key: value` lines between `---` fences, where a value
 * is a quoted string, an inline list (`[a, "b"]`), a number or bare text. Nested YAML isn't read;
 * such a value stays its raw text. Each field keeps its line, so edges can point at it.
 */
export interface FrontmatterField {
  value: string | number | string[];
  line: number;
  column: number;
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

function list(raw: string): string[] {
  const inner = raw.trim().slice(1, -1);
  const items: string[] = [];
  for (const match of inner.matchAll(/\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)'|([^,]+))/g)) {
    const item =
      match[1] !== undefined
        ? scalar(`"${match[1]}"`)
        : match[2] !== undefined
          ? match[2]
          : match[3];
    const text = String(item ?? "").trim();
    if (text) items.push(text);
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
    const raw = match[2] ?? "";
    const value = /^\[.*\]$/.test(raw.trim()) ? list(raw) : scalar(raw);
    fields.set(match[1] ?? "", { value, line: index + 1, column: (match[1] ?? "").length + 3 });
  }
  return { fields, bodyLine: close + 2 };
}

/** A field as text, or undefined. */
export const text = (field: FrontmatterField | undefined) =>
  typeof field?.value === "string" && field.value.trim() ? field.value : undefined;

/** A field as a list; a single value counts as a one-item list. */
export const items = (field: FrontmatterField | undefined) =>
  field === undefined ? [] : Array.isArray(field.value) ? field.value : [String(field.value)];
