import { describe, expect, it } from "vitest";
import {
  type CaseSource,
  FixtureSource,
  type FixtureTree,
  RecordReference,
  readRecordTable,
  referenceTo,
  resolveReference,
} from "../src";

// BW-05-11: references to case records that survive files moving (ADR-032).

const NS = "SYN-REF-001";
const observation = (id: string, claim: string) =>
  `---\ntype: observation\nid: ${id}\nstatus: verified\n---\n# ${id}\n\n> [!claim observed 0.80] ${claim}\n> ^clm-${id.slice(-3)}\n`;
const unnamedNote =
  "# Notes from the call\n\nThe hub went quiet after the launch.\n\n> [!claim hypothesis 0.30] The loaders share an operator.\n> ^clm-900\n\nMore to check later.\n";

const table = (files: FixtureTree["files"]) => readRecordTable(NS, new FixtureSource({ files }));
const ref = (id: string, extra: Partial<RecordReference> = {}): RecordReference => ({
  namespace: NS,
  kind: "record",
  id,
  ...extra,
});

describe("durable record references", () => {
  it("still resolve after the file moves, with the same digest", async () => {
    const before = await table({ "observations/OBS-001.md": observation("OBS-001", "A funds B.") });
    const found = resolveReference(before, ref("OBS-001"));
    if (found.status !== "found") throw new Error(found.status);
    const pinned = referenceTo(NS, found.location);

    const after = await table({
      "archive/2026/old-observation.md": observation("OBS-001", "A funds B."),
    });
    const moved = resolveReference(after, pinned);
    expect(moved.status).toBe("found");
    if (moved.status === "found")
      expect(moved.location.path).toBe("archive/2026/old-observation.md");
  });

  it("report a duplicate id as a collision, never picking one", async () => {
    const both = await table({
      "observations/OBS-001.md": observation("OBS-001", "A funds B."),
      "drafts/OBS-001 copy.md": observation("OBS-001", "A funds C."),
    });
    const resolved = resolveReference(both, ref("OBS-001"));
    expect(resolved.status).toBe("collision");
    if (resolved.status === "collision")
      expect(resolved.candidates.map((c) => c.path)).toEqual([
        "drafts/OBS-001 copy.md",
        "observations/OBS-001.md",
      ]);
  });

  it("say a path recreated with different bytes has changed", async () => {
    const first = await table({ "observations/OBS-001.md": observation("OBS-001", "A funds B.") });
    const found = resolveReference(first, ref("OBS-001"));
    if (found.status !== "found") throw new Error(found.status);
    const pinned = referenceTo(NS, found.location);

    // Deleted, then a new file at the same path with the same id and other words.
    const recreated = await table({
      "observations/OBS-001.md": observation("OBS-001", "A never funded B."),
    });
    const resolved = resolveReference(recreated, pinned);
    expect(resolved.status).toBe("changed");
    if (resolved.status === "changed") expect(resolved.pinned).toBe(pinned.digest);
    // Unpinned, the same reference finds what's there now.
    expect(resolveReference(recreated, ref("OBS-001")).status).toBe("found");
  });

  it("reach a note with no id through its block, and keep the block's digest over other edits", async () => {
    const before = await table({ "notes/call.md": unnamedNote });
    const block = resolveReference(before, ref("clm-900", { kind: "block" }));
    if (block.status !== "found") throw new Error(block.status);
    expect(block.location).toMatchObject({ path: "notes/call.md", line: 6 });
    expect(resolveReference(before, ref("notes/call")).status).toBe("missing");

    const pinned = referenceTo(NS, block.location);
    const edited = await table({
      "notes/moved/call.md": unnamedNote.replace("More to check later.", "Checked: nothing new."),
    });
    expect(resolveReference(edited, pinned).status).toBe("found");
    const reworded = await table({
      "notes/call.md": unnamedNote.replace("share an operator", "share a funder"),
    });
    expect(resolveReference(reworded, pinned).status).toBe("changed");
  });

  it("say missing, and name another case's reference as such", async () => {
    const one = await table({ "observations/OBS-001.md": observation("OBS-001", "A funds B.") });
    expect(resolveReference(one, ref("OBS-404")).status).toBe("missing");
    expect(resolveReference(one, { ...ref("OBS-001"), namespace: "OTHER-001" })).toEqual({
      status: "other-case",
      namespace: "OTHER-001",
    });
  });

  it("only list and read a source, never write it", async () => {
    const calls: string[] = [];
    const inner = new FixtureSource({
      files: {
        "observations/OBS-001.md": observation("OBS-001", "A funds B."),
        "notes/call.md": unnamedNote,
      },
    });
    const watched = new Proxy(inner, {
      get(target, name, receiver) {
        const value = Reflect.get(target, name, receiver);
        if (typeof value !== "function") return value;
        return (...args: unknown[]) => {
          calls.push(String(name));
          return value.apply(target, args);
        };
      },
    }) as CaseSource;
    await readRecordTable(NS, watched);
    expect(new Set(calls)).toEqual(new Set(["list", "read"]));
  });

  it("are a strict zod type", () => {
    expect(RecordReference.safeParse(ref("OBS-001")).success).toBe(true);
    expect(RecordReference.safeParse({ ...ref("OBS-001"), path: "a.md" }).success).toBe(false);
    expect(RecordReference.safeParse(ref("../OBS-001")).success).toBe(false);
    expect(RecordReference.safeParse(ref("OBS-001", { digest: "sha256:00" })).success).toBe(false);
  });
});
