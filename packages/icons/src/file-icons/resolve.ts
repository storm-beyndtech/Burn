import type { IconName } from "../names";

/** What a case holds, by the ending of its name. Anything else is a plain file. */
const byEnding: Readonly<Record<string, IconName>> = {
  md: "note",
  txt: "note",
  csv: "table",
  tsv: "table",
  json: "data",
  jsonl: "data",
  py: "script",
  sql: "script",
  js: "script",
  mjs: "script",
  ts: "script",
  sh: "script",
  rs: "script",
  png: "picture",
  jpg: "picture",
  jpeg: "picture",
  webp: "picture",
  gif: "picture",
  svg: "picture",
};

/** A chain read, `receipts/<digest>.json`, and not the response beside it (ADR-042). */
const receipt = /^receipts\/[0-9a-f]{64}\.json$/;

/** The glyph for a file, from its path in the case (ADR-046). */
export function fileGlyph(path: string): IconName {
  if (receipt.test(path)) return "receipt";
  const ending = /[^/]\.([^./]+)$/.exec(path)?.[1]?.toLowerCase();
  return (ending !== undefined && Object.hasOwn(byEnding, ending) && byEnding[ending]) || "file";
}
