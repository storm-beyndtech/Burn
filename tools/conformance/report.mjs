// The conformance report (BW-04-18, ADR-031): runs the extractors and the index over a case folder
// and describes what they read and what they missed, in counts and field names only. It never
// prints an address, signature, id, label, amount or line of text from the case, so its output can
// be pasted into a pull request. Names that could carry case data are replaced by "(other name)".

import { readdir, readFile } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import {
  buildIndex,
  isTransferTable,
  isWindowFile,
  parseClaimBlocks,
  parseWikilinks,
} from "../../packages/case-model/src/index.ts";

/** Folders a vault keeps for its tools, not its case. */
const TOOL_FOLDERS = new Set([".git", ".obsidian", ".trash", ".burn", "node_modules"]);
const TEXT = new Set([".md", ".markdown", ".csv", ".json", ".jsonl", ".txt", ".sql"]);

/** A vocabulary word: lowercase letters, `_` and `-`, no digits, so never an address or an id. */
const word = (value) => (/^[a-z][a-z_-]{0,23}$/.test(value) ? value : "(other value)");
/**
 * A key in frontmatter or JSON: snake_case or camelCase, no digits and never two capitals in a row,
 * so a label (`Hub H`), an id (`OBS-001`) or a piece of an address (`FFdBLY`) never passes.
 */
const key = (value) =>
  /^[a-z][A-Za-z_]{0,30}$/.test(value) && !/[A-Z]{2}/.test(value) ? value : "(other name)";
/** A column heading: words, spaces and a little punctuation, no digits or capitals in a row. */
const column = (value) =>
  /^[A-Za-z][A-Za-z _/().-]{0,30}$/.test(value) && !/[A-Z]{2}/.test(value) ? value : "(other name)";
/** An extension: short, letters and digits. */
const extension = (path) => {
  const ext = extname(path).toLowerCase();
  return /^\.[a-z0-9]{1,8}$/.test(ext) ? ext : "(none)";
};

/** A problem's message with its data taken out: only lowercase words and "Solana" stay. */
export function problemKind(message) {
  return message
    .split(/\s+/)
    .map((part) => {
      const bare = part.replace(/[,:;.]$/, "");
      const tail = part.slice(bare.length);
      return /^[a-z][a-z_-]{0,23}$/.test(bare) || bare === "Solana" ? part : `…${tail}`;
    })
    .join(" ");
}

class Tally {
  counts = new Map();
  add(name, by = 1) {
    this.counts.set(name, (this.counts.get(name) ?? 0) + by);
  }
  get size() {
    return this.counts.size;
  }
  lines(indent = "  ") {
    return [...this.counts]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .map(([name, count]) => `${indent}${name}: ${count}`);
  }
}

async function walk(root, folder, out, skipped) {
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      if (TOOL_FOLDERS.has(entry.name)) skipped.add(entry.name);
      else await walk(root, path, out, skipped);
    } else if (entry.isFile()) {
      out.push(relative(root, path).replaceAll("\\", "/"));
    }
  }
}

const WIKILINK = /\[\[[^\]\n]+\]\]/g;

/**
 * A note's frontmatter: each key with its plain value, how many wikilinks each key holds (on its
 * line or in its list), and the line the body starts on.
 */
function frontmatter(content) {
  const lines = content.split(/\r?\n/);
  if (lines[0]?.trim() !== "---") return undefined;
  const fields = new Map();
  const links = new Map();
  let current;
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === "---") return { fields, links, body: lines.slice(i + 1).join("\n") };
    const match = /^([^\s:#-][^:]*):\s*(.*)$/.exec(line);
    if (match) {
      current = match[1].trim();
      fields.set(current, match[2].trim().replace(/^["']|["']$/g, ""));
    }
    const count = line.match(WIKILINK)?.length ?? 0;
    if (count && current) links.set(current, (links.get(current) ?? 0) + count);
  }
  return undefined;
}

/** The fields whose values are a vocabulary, so their values are shown as words. */
const VOCABULARY = ["type", "tier", "evidence_state", "status", "confidence"];

function headerCells(line) {
  return line
    .replace(/\r$/, "")
    .split(",")
    .map((cell) => cell.trim().replace(/^"|"$/g, ""));
}

/** Builds the report for the case folder at `root`. */
export async function conformanceReport(root) {
  const paths = [];
  const skippedFolders = new Set();
  await walk(root, root, paths, skippedFolders);
  paths.sort();

  const byExtension = new Tally();
  const files = [];
  for (const path of paths) {
    const ext = extension(path);
    byExtension.add(ext);
    if (TEXT.has(ext)) files.push({ path, ext, content: await readFile(join(root, path), "utf8") });
  }

  const index = buildIndex(
    files
      // A window's files are counted but not indexed, as in the app (ADR-053).
      .filter((file) => file.ext !== ".txt" && file.ext !== ".sql" && !isWindowFile(file.path))
      .map(({ path, content }) => ({ path, content })),
  );
  const { graph } = index;
  const kindsFrom = (path) => {
    const put = index.files.get(path);
    const nodes = new Tally();
    const edges = new Tally();
    for (const id of put?.nodes ?? [])
      if (graph.hasNode(id)) nodes.add(graph.getNodeAttribute(id, "kind"));
    for (const id of put?.edges ?? [])
      if (graph.hasEdge(id)) edges.add(graph.getEdgeAttribute(id, "kind"));
    return { nodes: nodes.counts, edges: edges.counts };
  };

  // Notes.
  const notes = files.filter((file) => file.ext === ".md" || file.ext === ".markdown");
  const noteKeys = new Tally();
  const values = new Map(VOCABULARY.map((name) => [name, new Tally()]));
  const types = new Map();
  const linkFields = new Tally();
  let withFrontmatter = 0;
  let bodyLinks = 0;
  let codeLinks = 0;
  let claims = 0;
  let claimsRead = 0;
  for (const note of notes) {
    const found = frontmatter(note.content);
    const body = found?.body ?? note.content;
    const prose = parseWikilinks(body).length;
    bodyLinks += prose;
    codeLinks += (body.match(WIKILINK)?.length ?? 0) - prose;
    claims += body.match(/^\s*>\s*\[!claim/gim)?.length ?? 0;
    claimsRead += parseClaimBlocks(body).length;
    if (!found) continue;
    const { fields, links } = found;
    withFrontmatter++;
    for (const name of fields.keys()) noteKeys.add(key(name));
    for (const [name, count] of links) linkFields.add(key(name), count);
    for (const name of VOCABULARY) {
      if (!fields.has(name)) continue;
      const value = fields.get(name);
      values
        .get(name)
        .add(
          name === "confidence" && /^(0|1|0?\.\d+|1\.0+)$/.test(value) ? "(number)" : word(value),
        );
    }
    const type = fields.has("type") ? word(fields.get("type")) : "(no type)";
    const seen = types.get(type) ?? { notes: 0, records: 0 };
    seen.notes++;
    const { nodes } = kindsFrom(note.path);
    if ([...nodes.keys()].some((kind) => !["note", "unresolved", "claim"].includes(kind)))
      seen.records++;
    types.set(type, seen);
  }

  // Tables.
  const tables = new Map();
  for (const table of files.filter((file) => file.ext === ".csv")) {
    const firstLine = table.content.slice(0, table.content.indexOf("\n") + 1 || undefined);
    const cells = headerCells(firstLine);
    const shown = cells.slice(0, 16).map(column);
    if (cells.length > 16) shown.push(`(${cells.length - 16} more)`);
    const name = shown.join(", ");
    const rows = table.content.split("\n").filter((line, i) => i > 0 && line.trim()).length;
    const read = isTransferTable(firstLine);
    const { edges } = kindsFrom(table.path);
    const seen = tables.get(name) ?? { files: 0, rows: 0, read, edges: 0 };
    seen.files++;
    seen.rows += rows;
    seen.edges += [...edges.values()].reduce((sum, count) => sum + count, 0);
    tables.set(name, seen);
  }

  // JSON.
  const shapes = new Map();
  let unparsed = 0;
  let jsonRead = 0;
  for (const file of files.filter((f) => f.ext === ".json" || f.ext === ".jsonl")) {
    if (kindsFrom(file.path).edges.size > 0) jsonRead++;
    let value;
    try {
      value =
        file.ext === ".jsonl"
          ? file.content
              .split("\n")
              .filter((line) => line.trim())
              .map((line) => JSON.parse(line))
          : JSON.parse(file.content);
    } catch {
      unparsed++;
      continue;
    }
    const sample = Array.isArray(value) ? value.slice(0, 50) : [value];
    const names = new Set();
    for (const item of sample) {
      if (item && typeof item === "object" && !Array.isArray(item))
        for (const name of Object.keys(item)) names.add(key(name));
    }
    const shape = `${file.ext === ".jsonl" ? "lines" : Array.isArray(value) ? "array" : typeof value === "object" && value ? "object" : "value"}${names.size ? ` with ${[...names].sort().join(", ")}` : ""}`;
    shapes.set(shape, (shapes.get(shape) ?? 0) + 1);
  }

  // Links: the edges an extractor wrote by name, and whether the index found what they name.
  const links = new Map();
  graph.forEachEdge((_id, edge) => {
    const seen = links.get(edge.kind) ?? { all: 0, unresolved: 0 };
    seen.all++;
    if (edge.from.startsWith("unresolved:") || edge.to.startsWith("unresolved:")) seen.unresolved++;
    links.set(edge.kind, seen);
  });

  const problems = new Tally();
  for (const problem of index.problems) problems.add(problemKind(problem.message));

  const out = ["Conformance report (counts and field names only)", ""];
  out.push(`Files: ${paths.length}`, ...byExtension.lines());
  if (skippedFolders.size)
    out.push(`  tool folders skipped: ${[...skippedFolders].sort().join(", ")}`);
  out.push("", `Notes: ${notes.length}, with frontmatter: ${withFrontmatter}`);
  out.push(
    `  wikilinks in the body: ${bodyLinks}, inside code (text, not links): ${codeLinks}`,
    `  claim callouts: ${claims}, read as claims: ${claimsRead}`,
  );
  const inFrontmatter = [...linkFields.counts.values()].reduce((sum, count) => sum + count, 0);
  out.push(`  wikilinks in frontmatter: ${inFrontmatter}`, ...linkFields.lines("    "));
  out.push("  by type (notes, read into a record):");
  for (const [type, seen] of [...types].sort(
    (a, b) => b[1].notes - a[1].notes || (a[0] < b[0] ? -1 : 1),
  ))
    out.push(`    ${type}: ${seen.notes}, ${seen.records} read`);
  out.push("  frontmatter fields:", ...noteKeys.lines("    "));
  for (const [name, tally] of values)
    if (tally.size) out.push(`  values of ${name}:`, ...tally.lines("    "));
  out.push("", `Tables: ${[...tables.values()].reduce((sum, t) => sum + t.files, 0)}`);
  for (const [name, seen] of tables)
    out.push(
      `  [${seen.read ? "read" : "not read"}] ${seen.files} file(s), ${seen.rows} rows, ${seen.edges} edges: ${name}`,
    );
  out.push(
    "",
    `JSON files: ${[...shapes.values()].reduce((sum, n) => sum + n, 0) + unparsed} (${jsonRead} with something the graph keeps)`,
  );
  if (unparsed) out.push(`  not valid JSON: ${unparsed}`);
  for (const [shape, count] of [...shapes].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)))
    out.push(`  ${count} × ${shape}`);
  out.push("", `Graph: ${graph.order} nodes, ${graph.size} edges`);
  for (const [kind, ids] of [...index.nodesByKind].sort()) out.push(`  ${kind} nodes: ${ids.size}`);
  out.push("  edges by kind (all, unresolved):");
  for (const [kind, seen] of [...links].sort())
    out.push(`    ${kind}: ${seen.all}, ${seen.unresolved} unresolved`);
  out.push("", `Problems: ${index.problems.length}`, ...problems.lines());
  return `${out.join("\n")}\n`;
}
