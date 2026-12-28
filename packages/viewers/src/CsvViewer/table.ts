/** One record of the file, with the line it starts on. */
export type Record = { line: number; cells: string[] };

/** The records of a CSV or TSV file (RFC 4180): a quoted value may hold the separator, a quote and line breaks. */
export function recordsOf(text: string, separator: string): Record[] {
  const records: Record[] = [];
  let line = 1;
  let record: Record = { line, cells: [] };
  let at = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  while (at < text.length) {
    let value = "";
    if (text[at] === '"') {
      at += 1;
      for (;;) {
        const end = text.indexOf('"', at);
        if (end === -1) throw new Error(`The quote opened on line ${line} is never closed.`);
        value += text.slice(at, end);
        at = end + 1;
        if (text[at] !== '"') break;
        value += '"';
        at += 1;
      }
    }
    const from = at;
    while (at < text.length && text[at] !== separator && text[at] !== "\n") at += 1;
    value += text.slice(from, at);
    const ends = at >= text.length || text[at] === "\n";
    record.cells.push(ends && value.endsWith("\r") ? value.slice(0, -1) : value);
    // A quoted value can run over several lines.
    line += value.split("\n").length - 1;
    at += 1;
    if (!ends && at < text.length) continue;
    if (!ends) record.cells.push("");
    if (record.cells.length > 1 || record.cells[0] !== "") records.push(record);
    line += 1;
    record = { line, cells: [] };
  }
  return records;
}

/** The separator the first line uses most. */
export const separatorOf = (text: string): string => {
  const head = text.slice(0, text.indexOf("\n") === -1 ? undefined : text.indexOf("\n"));
  const count = (each: string) => head.split(each).length;
  return ["\t", ";"].reduce((best, each) => (count(each) > count(best) ? each : best), ",");
};

export type Kind = "number" | "key" | "text";
const NUMBER = /^-?\d+(?:\.\d+)?$/;
const KEY = /^(?:0x[0-9a-fA-F]{40,}|[1-9A-HJ-NP-Za-km-z]{32,})$/;

/** What a column holds, when every value it has agrees: numbers, or addresses and signatures. */
export function kindOf(values: readonly string[]): Kind {
  const given = values.filter((value) => value !== "");
  if (given.length === 0) return "text";
  if (given.every((value) => NUMBER.test(value))) return "number";
  return given.every((value) => KEY.test(value)) ? "key" : "text";
}

/** By value and not by float: a token amount can have more digits than a number holds. */
function byNumber(a: string, b: string): number {
  const down = a.startsWith("-");
  if (down !== b.startsWith("-")) return down ? -1 : 1;
  const parts = (value: string) =>
    value
      .replace("-", "")
      .replace(/^0+(?=\d)/, "")
      .split(".");
  const [whole = "", part = ""] = parts(a);
  const [other = "", rest = ""] = parts(b);
  const way =
    whole.length - other.length ||
    (whole < other ? -1 : whole > other ? 1 : part < rest ? -1 : part > rest ? 1 : 0);
  return down ? -way : way;
}

export const comparing = (kind: Kind, column: number) => (a: Record, b: Record) => {
  const [one = "", two = ""] = [a.cells[column], b.cells[column]];
  if (one === "" || two === "") return (one === "" ? 1 : 0) - (two === "" ? 1 : 0);
  return kind === "number" ? byNumber(one, two) : one < two ? -1 : one > two ? 1 : 0;
};
