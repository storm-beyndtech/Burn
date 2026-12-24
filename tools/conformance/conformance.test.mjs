// BW-04-18: the conformance report reads the generated cases and prints nothing from them but
// counts and field names. The cases are generated into a temporary folder, so the test needs no
// `pnpm fixtures:gen` first.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { register } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

register("./resolve-ts.mjs", import.meta.url);
const { conformanceReport, problemKind } = await import("./report.mjs");
const { generateLaunchDesk } = await import("../../packages/fixtures/scripts/generate.ts");
const { generateWorstCase } = await import("../../packages/fixtures/scripts/worst-case.ts");

const cli = fileURLToPath(new URL("./cli.mjs", import.meta.url));
let temp;
const cases = {};

function write(root, files) {
  for (const file of files) {
    const target = join(root, file.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file.content);
  }
}

before(async () => {
  temp = await mkdtemp(join(tmpdir(), "burn-conformance-"));
  const worst = await generateWorstCase(1);
  cases.worst = { root: join(temp, "worst-case"), files: worst.files };
  cases.desk = { root: join(temp, "launch-desk"), files: await generateLaunchDesk(1) };
  for (const { root, files } of Object.values(cases)) write(root, files);
  for (const folder of worst.emptyFolders)
    mkdirSync(join(cases.worst.root, folder), { recursive: true });
  cases.worst.report = await conformanceReport(cases.worst.root);
  cases.desk.report = await conformanceReport(cases.desk.root);
});

after(async () => {
  if (temp) await rm(temp, { recursive: true, force: true });
});

test("reads JSON as the index does, and says how many files gave the graph something", async () => {
  const root = join(temp, "saved");
  const [from, to] = [
    "GJdEHyna9U9Ha1dFvR31CPkffHiUjbXN7iyAGZnD8nYU",
    "EiSzonxXNpK622F4pKiWUjuUk3upJ8LsFYyydUqA5VQJ",
  ];
  const answer = (err) => ({
    blockTime: 1_780_272_197,
    meta: { err, preBalances: [1], postBalances: [1] },
    transaction: {
      signatures: [
        "Y9b2JhE6JpEQqCBJMCfp2jqpQz8vRq8V1zSoqXUDAGxCaQac68D298WNLdsB1VibQoRHqx1ddDqWvPkcDCdoKgb",
      ],
      message: {
        accountKeys: [{ pubkey: from, signer: true }, { pubkey: to }],
        instructions: [
          {
            program: "system",
            parsed: {
              type: "transfer",
              info: { source: from, destination: to, lamports: 5 },
            },
          },
        ],
      },
    },
  });
  write(root, [
    { path: "data/moved.json", content: JSON.stringify(answer(null)) },
    { path: "data/failed.json", content: JSON.stringify(answer({ InstructionError: [0, "x"] })) },
    { path: "data/other.json", content: "{}" },
  ]);
  const report = await conformanceReport(root);
  assert.match(report, /JSON files: 3 \(1 with something the graph keeps\)/);
  assert.match(report, /funds: 1, 0 unresolved/);
  assert.match(report, /failed transaction: no funds moved: 1/);
});

/** A plain word, a field name or a whole number small enough to be a count: what the report prints. */
const vocabulary = (value) =>
  value.length < 4 ||
  /^[A-Za-z]+$/.test(value) ||
  /^[a-z][a-z_-]*$/.test(value) ||
  /^\d{1,5}$/.test(value);

/**
 * Everything in a case that is data, not vocabulary: frontmatter values, headings, table cells
 * below the header, JSON values, and every id and base58 key anywhere.
 */
function caseData(files) {
  const found = new Set();
  const add = (value) => {
    const text = String(value)
      .trim()
      .replace(/^["']|["']$/g, "");
    if (!vocabulary(text)) found.add(text);
  };
  const walk = (value) => {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object") Object.values(value).forEach(walk);
    else if (value !== null && value !== undefined) add(value);
  };
  for (const { path, content } of files) {
    for (const key of content.match(/[1-9A-HJ-NP-Za-km-z]{32,88}/g) ?? []) add(key);
    for (const id of content.match(/\b[A-Z]{2,}-[A-Z0-9-]*\d\b/g) ?? []) add(id);
    if (path.endsWith(".md")) {
      for (const [, heading] of content.matchAll(/^#+\s+(.+)$/gm)) add(heading);
      const head = /^---\n([\s\S]*?)\n---/.exec(content)?.[1] ?? "";
      for (const [, value] of head.matchAll(/^[^:\n]+:\s*(.+)$/gm)) add(value);
      for (const [, item] of head.matchAll(/^\s+-\s+(.+)$/gm)) add(item);
    } else if (path.endsWith(".csv")) {
      for (const row of content.split("\n").slice(1)) for (const cell of row.split(",")) add(cell);
    } else if (path.endsWith(".json")) {
      walk(JSON.parse(content));
    } else if (path.endsWith(".jsonl")) {
      for (const line of content.split("\n").filter(Boolean)) walk(JSON.parse(line));
    }
  }
  return found;
}

for (const name of ["worst", "desk"]) {
  test(`the ${name} case report holds no case data`, () => {
    const { report, files } = cases[name];
    const leaked = [...caseData(files)].filter((value) => report.includes(value));
    assert.deepEqual(leaked.slice(0, 5), []);
  });
}

test("the worst case is read in full", () => {
  const { report } = cases.worst;
  assert.match(report, /^Files: 50$/m);
  assert.match(report, /^ {4}observation: 3, 3 read$/m);
  assert.match(report, /^ {2}\[read\] 1 file\(s\), 10000 rows, \d+ edges: signature, slot, /m);
  assert.match(report, /^ {2}claim callouts: 3, read as claims: 3$/m);
  assert.match(report, /^Problems: 0$/m);
});

test("names that could carry case data are hidden", () => {
  // The launch desk's wallet map is keyed by address.
  assert.match(cases.desk.report, /object with \(other name\)/);
  assert.match(cases.desk.report, /\[not read\] 1 file\(s\), \d+ rows, 0 edges: id, public_label/);
});

test("problems are reported by kind, without their data", () => {
  assert.equal(problemKind("OBS-001 has no tier"), "… has no tier");
  assert.equal(
    problemKind("not a Solana address: 9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin"),
    "not a Solana address: …",
  );
  assert.equal(problemKind("HYP-002 has an unknown status: Weird"), "… has an unknown status: …");
  assert.equal(problemKind("lamports must be a whole number"), "lamports must be a whole number");
});

test("pnpm conformance prints the report and exits 0", () => {
  const run = spawnSync(
    process.execPath,
    ["--experimental-strip-types", "--no-warnings", cli, cases.worst.root],
    {
      encoding: "utf8",
    },
  );
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout, cases.worst.report);
});

test("a missing folder is a usage error", () => {
  const run = spawnSync(
    process.execPath,
    ["--experimental-strip-types", "--no-warnings", cli, join(temp, "absent")],
    {
      encoding: "utf8",
    },
  );
  assert.equal(run.status, 1);
  assert.match(run.stderr, /Usage: pnpm conformance <case folder>/);
  assert.equal(run.stdout, "");
});
