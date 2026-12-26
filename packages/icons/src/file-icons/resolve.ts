import type { SetiGlyph } from "./seti";

/** The colour of a kind of file: `--file-<hue>`, or the icons' own for a file of no known kind. */
export type FileHue =
  | "blue"
  | "green"
  | "grey"
  | "orange"
  | "pink"
  | "plain"
  | "purple"
  | "receipt"
  | "red"
  | "yellow";

/** A file's glyph and its colour. A receipt is Burn's own kind of file, so its glyph is ours too. */
export type FileLook = { glyph: SetiGlyph | "receipt"; hue: FileHue };

const plain: FileLook = { glyph: "file", hue: "plain" };
const look = (glyph: SetiGlyph, hue: FileHue): FileLook => ({ glyph, hue });
const script = look("javascript", "yellow");
const typed = look("typescript", "blue");
const picture = look("image", "purple");
const settings = look("config", "grey");
const json = look("json", "yellow");
const archive = look("archive", "grey");
const yaml = look("yaml", "purple");
const table = look("table", "green");

/** Which file has which look, by the ending of its name: Seti's own choices (BW-07-01). */
const byEnding: Readonly<Record<string, FileLook>> = {
  bash: look("shell", "green"),
  canvas: json,
  css: look("css", "blue"),
  csv: table,
  cjs: script,
  docx: look("word", "blue"),
  env: settings,
  gif: picture,
  gz: archive,
  html: look("html", "orange"),
  ini: settings,
  ipynb: look("notebook", "blue"),
  jpeg: picture,
  jpg: picture,
  js: script,
  json,
  jsonl: json,
  jsx: script,
  lock: look("lock", "green"),
  md: look("markdown", "blue"),
  mjs: script,
  pdf: look("pdf", "red"),
  png: picture,
  ps1: look("shell", "blue"),
  py: look("python", "blue"),
  rs: look("rust", "grey"),
  sh: look("shell", "green"),
  sha256: look("lock", "green"),
  sql: look("database", "pink"),
  svg: look("svg", "purple"),
  tar: archive,
  toml: settings,
  ts: typed,
  tsv: table,
  tsx: typed,
  webp: picture,
  xlsx: look("sheet", "green"),
  xml: look("xml", "orange"),
  yaml,
  yml: yaml,
  zip: archive,
};

/** Files known by their whole name, whatever they end in. */
const byName: Readonly<Record<string, FileLook>> = {
  license: look("license", "yellow"),
  "license.md": look("license", "yellow"),
  "license.txt": look("license", "yellow"),
  readme: look("info", "blue"),
  "readme.md": look("info", "blue"),
  "readme.txt": look("info", "blue"),
};

/** A chain read, `receipts/<digest>.json`, and not the response beside it (ADR-042). */
const receipt = /^receipts\/[0-9a-f]{64}\.json$/;
const own = (from: Readonly<Record<string, FileLook>>, key: string | undefined) =>
  key !== undefined && Object.hasOwn(from, key) ? from[key] : undefined;

/** How a file is drawn, from its path in the case (ADR-046). */
export function fileLook(path: string): FileLook {
  if (receipt.test(path)) return { glyph: "receipt", hue: "receipt" };
  const name = path.slice(path.lastIndexOf("/") + 1).toLowerCase();
  const ending = /[^.]\.([^.]+)$/.exec(name)?.[1];
  return own(byName, name) ?? own(byEnding, ending) ?? plain;
}
