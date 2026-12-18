import {
  buildIndex,
  type CaseIndex,
  createIncrementalIndex,
  type FileChange,
  sha256Hex,
} from "@burn/case-model";
import { beforeAll, describe, expect, it } from "vitest";
import { type GeneratedFile, generateLaunchDesk } from "../scripts/generate";

// BW-04-13 on the launch desk: an edited note updates the index within the 50ms budget
// (08-guardrails), and the index it leaves is the one a full rebuild gives.

const encode = (text: string) =>
  new (
    globalThis as unknown as { TextEncoder: new () => { encode(t: string): Uint8Array } }
  ).TextEncoder().encode(text);
const byId = <T extends { id: string }>(list: T[]) =>
  list.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

/** The whole index, in an order that doesn't depend on how it was built. */
const digest = (index: CaseIndex) =>
  sha256Hex(
    encode(
      JSON.stringify(
        [
          byId(index.graph.mapNodes((id, attributes) => ({ id, attributes }))),
          byId(index.graph.mapEdges((id, attributes, from, to) => ({ id, from, to, attributes }))),
          [...index.files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
          index.problems,
        ],
        (_, value) => (typeof value === "bigint" ? `${value}n` : value),
      ),
    ),
  );

const clock = (globalThis as unknown as { performance: { now(): number } }).performance;

let files: GeneratedFile[];
beforeAll(async () => {
  files = await generateLaunchDesk(1);
}, 60_000);

describe("the launch-desk index, kept up to date", () => {
  it("updates for an edited note within 50ms and matches a full rebuild", async () => {
    const incremental = createIncrementalIndex(files);
    const current = new Map(files.map((file) => [file.path, file.content]));
    const notes = files.filter((file) => file.path.endsWith(".md"));
    const edits: FileChange[] = notes
      .filter((_, index) => index % 40 === 0)
      .map((note, index) => ({
        type: "changed",
        path: note.path,
        content: `${note.content}\nSee [[OBS-00${(index % 9) + 1}]], WAL-00${(index % 9) + 1} and [[nowhere-${index}]].\n`,
      }));
    expect(edits.length).toBeGreaterThan(10);
    const times: number[] = [];
    for (const edit of edits) {
      const started = clock.now();
      const change = incremental.apply([edit]);
      times.push(clock.now() - started);
      expect(change.edges.added.length).toBeGreaterThan(0);
      if (edit.type !== "removed") current.set(edit.path, edit.content);
    }
    expect(Math.max(...times)).toBeLessThan(50);

    const full = buildIndex([...current].map(([path, content]) => ({ path, content })));
    expect(await digest(incremental.index)).toBe(await digest(full));
  }, 60_000);
});
