import { type CaseChange, type CaseEntry, type CaseSource, comparePaths } from "./CaseSource";
import type { FixtureTree } from "./FixtureSource";

/**
 * The contract every `CaseSource` passes (ADR-013). It is plain TypeScript, not a test file, so
 * `@burn/sources`, the desktop app and Node scripts can run it on their own sources:
 *
 *   expect(await caseSourceContract({ create, change })).toEqual([]);
 *
 * It returns one line per broken rule, and an empty list when the source passes.
 */
export interface CaseSourceContractSubject {
  /** Makes a source holding exactly `tree` (`caseSourceContractTree` unless a check says otherwise). */
  create(tree: FixtureTree): Promise<CaseSource>;
  /**
   * Changes a file behind the source's back, the way an editor would: `null` removes it. Leave it
   * out for a source nothing else can change, and the watch rules are skipped.
   */
  change?(source: CaseSource, path: string, content: Uint8Array | null): Promise<void>;
  /** How long `watch` may take to report a change. Default 2000 ms. */
  watchTimeoutMs?: number;
  /** How long to wait before deciding no change was reported. Default 100 ms. */
  quietMs?: number;
}

const bytes = (...values: number[]) => new Uint8Array(values);
const everyByte = new Uint8Array(256).map((_, index) => index);

/** A small case with the shapes that break sources: Unicode names, binary, empty files and folders. */
export const caseSourceContractTree: FixtureTree = {
  files: {
    "CASE.md": "# Synthetic case\n\nSee [[notes/funding]].\n",
    "notes/funding.md": "---\ntier: observed\n---\n# Funding\n",
    "notes/Ünïcode — 漢字 notes.md": "Names are bytes, not ASCII.\n",
    "evidence/raw/every-byte.bin": everyByte,
    "evidence/empty.txt": bytes(),
    "a/b/c/d/e/deep.json": "{}\n",
  },
  emptyFolders: ["reviews"],
};

interface Platform {
  TextEncoder: new () => { encode(text: string): Uint8Array };
  setTimeout(callback: () => void, ms: number): unknown;
}
const platform = globalThis as unknown as Platform;

const encode = (content: Uint8Array | string) =>
  typeof content === "string" ? new platform.TextEncoder().encode(content) : content;
const sleep = (ms: number) => new Promise<void>((resolve) => platform.setTimeout(resolve, ms));
const sameBytes = (a: Uint8Array, b: Uint8Array) =>
  a.byteLength === b.byteLength && a.every((value, index) => value === b[index]);

function expectedEntries(tree: FixtureTree): CaseEntry[] {
  const folders = new Set(tree.emptyFolders ?? []);
  const files: CaseEntry[] = [];
  for (const [path, content] of Object.entries(tree.files)) {
    const parts = path.split("/");
    for (let depth = 1; depth < parts.length; depth++) folders.add(parts.slice(0, depth).join("/"));
    files.push({ kind: "file", path, size: encode(content).byteLength });
  }
  const entries = [...[...folders].map((path): CaseEntry => ({ kind: "folder", path })), ...files];
  return entries.sort((a, b) => comparePaths(a.path, b.path));
}

const describeEntries = (entries: CaseEntry[]) =>
  entries
    .map((entry) => (entry.kind === "file" ? `${entry.path} (${entry.size})` : `${entry.path}/`))
    .join(", ");

async function refusal(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
    return "nothing";
  } catch (error) {
    const { name, code } = error as { name?: string; code?: string };
    return name === "CaseSourceError" ? String(code) : `a ${name ?? "non-error"} without a code`;
  }
}

export async function caseSourceContract(subject: CaseSourceContractSubject): Promise<string[]> {
  const failures: string[] = [];
  const tree = caseSourceContractTree;
  const source = await subject.create(tree);

  // list: every file and folder once, sorted, with sizes.
  const expected = expectedEntries(tree);
  const listed = await source.list();
  if (describeEntries(listed) !== describeEntries(expected)) {
    failures.push(
      `list: expected [${describeEntries(expected)}], got [${describeEntries(listed)}]`,
    );
  }

  // read: exact bytes, as a copy the caller owns.
  for (const [path, content] of Object.entries(tree.files)) {
    const read = await source.read(path).catch(() => undefined);
    if (!read || !sameBytes(read, encode(content))) {
      failures.push(`read: ${path} didn't come back byte for byte`);
      continue;
    }
    if (read.byteLength > 0) {
      read[0] = (read[0] ?? 0) ^ 0xff;
      const again = await source.read(path);
      if (!sameBytes(again, encode(content)))
        failures.push(`read: changing a result changed ${path}`);
    }
  }

  // read: refusals carry a code.
  const refusals: [string, string][] = [
    ["missing.md", "not-found"],
    ["notes/missing.md", "not-found"],
    ["notes", "not-a-file"],
    ["reviews", "not-a-file"],
    ["../outside.md", "invalid-path"],
    ["/CASE.md", "invalid-path"],
    ["notes\\funding.md", "invalid-path"],
    ["notes//funding.md", "invalid-path"],
    ["./CASE.md", "invalid-path"],
    ["", "invalid-path"],
  ];
  for (const [path, code] of refusals) {
    const got = await refusal(() => source.read(path));
    if (got !== code)
      failures.push(`read: ${JSON.stringify(path)} should be refused as ${code}, got ${got}`);
  }

  if (describeEntries(await source.list()) !== describeEntries(expected)) {
    failures.push("list: reading changed the listing");
  }

  if (subject.change) failures.push(...(await watchRules(subject, source, subject.change)));
  return failures;
}

async function watchRules(
  subject: CaseSourceContractSubject,
  source: CaseSource,
  change: NonNullable<CaseSourceContractSubject["change"]>,
): Promise<string[]> {
  const failures: string[] = [];
  const timeout = subject.watchTimeoutMs ?? 2000;
  const quiet = subject.quietMs ?? 100;
  const first: CaseChange[] = [];
  const second: CaseChange[] = [];
  const stopFirst = source.watch((changes) => first.push(...changes));
  const stopSecond = source.watch((changes) => second.push(...changes));

  const until = async (seen: CaseChange[], want: CaseChange) => {
    for (let waited = 0; waited <= timeout; waited += 10) {
      if (seen.some((item) => item.type === want.type && item.path === want.path)) return true;
      await sleep(10);
    }
    return false;
  };
  const step = async (path: string, content: Uint8Array | null, want: CaseChange["type"]) => {
    first.length = 0;
    second.length = 0;
    await change(source, path, content);
    for (const [name, seen] of [
      ["the first listener", first],
      ["the second listener", second],
    ] as const) {
      if (!(await until(seen, { type: want, path }))) {
        failures.push(`watch: ${name} wasn't told ${path} was ${want}`);
      }
    }
    await sleep(quiet);
    if (first.filter((item) => item.path === path).length > 1) {
      failures.push(`watch: ${path} was reported more than once for one change`);
    }
  };

  await step("notes/funding.md", encode("---\ntier: derived\n---\n# Funding\n"), "changed");
  await step("notes/new.md", encode("# New\n"), "added");
  await step("evidence/empty.txt", null, "removed");

  const files = new Map((await source.list()).map((entry) => [entry.path, entry]));
  if (files.get("notes/new.md")?.kind !== "file")
    failures.push("watch: an added file isn't listed");
  if (files.has("evidence/empty.txt")) failures.push("watch: a removed file is still listed");
  const changed = await source.read("notes/funding.md").catch(() => undefined);
  if (!changed || !sameBytes(changed, encode("---\ntier: derived\n---\n# Funding\n"))) {
    failures.push("watch: a changed file reads its old bytes");
  }

  stopFirst();
  second.length = 0;
  first.length = 0;
  await change(source, "notes/new.md", encode("# New, edited\n"));
  if (!(await until(second, { type: "changed", path: "notes/new.md" }))) {
    failures.push("watch: stopping one listener stopped the other");
  }
  await sleep(quiet);
  if (first.length > 0) failures.push("watch: a stopped listener was still called");

  stopSecond();
  second.length = 0;
  await change(source, "notes/new.md", null);
  await sleep(quiet);
  if (second.length > 0) failures.push("watch: a stopped listener was still called");
  return failures;
}
