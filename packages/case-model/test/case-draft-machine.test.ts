import { expect, test } from "vitest";
import { importPreparedCaseV2 } from "../src/import/prepared-case-v2";
import { prepareCase, step, transition } from "../src/machines/case-draft-machine";

test("exports only a previewed snapshot, retains it on cancellation, and ignores a late write after closing", () => {
  const editing = { status: "editing" } as const;
  const files = { manifest: '{"version":2}', evidence: '{"claims":[]}' };
  expect(transition(editing, { type: "export" })).toBe(editing);
  const preparing = transition(editing, { type: "prepare" });
  expect(transition(preparing, { type: "failed" })).toEqual({
    status: "editing",
    error: "preview",
  });
  const preview = transition(preparing, { type: "prepared", files });
  const exporting = transition(preview, { type: "export" });
  expect(transition(exporting, { type: "export" })).toBe(exporting);
  expect(transition(exporting, { type: "failed" })).toEqual({ status: "preview", files });
  expect(transition(exporting, { type: "saved" })).toEqual({ status: "saved", files });
  const disposed = transition(exporting, { type: "dispose" });
  expect(transition(disposed, { type: "saved" })).toBe(disposed);
});

// Added in Burn (BW-04-07): the effects `step` returns, and the drafted files against BW-04-02's importer.
test("step prepares on request and exports only the previewed files", () => {
  const files = { manifest: '{"version":2}', evidence: '{"claims":[]}' };
  expect(step({ status: "editing" }, { type: "export" }).effects).toEqual([]);
  const preparing = step({ status: "editing" }, { type: "prepare" });
  expect(preparing.effects).toEqual([{ type: "prepare" }]);
  const preview = step(preparing.state, { type: "prepared", files });
  expect(preview.effects).toEqual([]);
  const exporting = step(preview.state, { type: "export" });
  expect(exporting.effects).toEqual([{ type: "export", files }]);
  expect(step(exporting.state, { type: "export" }).effects).toEqual([]);
  expect(step({ status: "disposed" }, { type: "prepare" }).effects).toEqual([]);
});

test("a prepared draft imports as a prepared case v2", async () => {
  const draft = {
    id: "case-synthetic-draft",
    revision: "r1",
    statement: "The loader funded three creators.",
    scope: "Funding, first week",
    level: "hypothesis" as const,
    sources: [{ path: "notes/funding.md", title: "funding.md", excerpt: "Loader to creators." }],
  };
  const files = await prepareCase(draft);
  const bytes = (text: string) =>
    new (
      globalThis as unknown as { TextEncoder: new () => { encode(t: string): Uint8Array } }
    ).TextEncoder().encode(text);
  const imported = await importPreparedCaseV2({
    manifest: bytes(files.manifest),
    evidence: bytes(files.evidence),
  });
  expect(imported.case).toMatchObject({ id: draft.id, revision: "r1" });
  expect(imported.claims).toEqual([
    {
      id: "finding-1",
      statement: draft.statement,
      scope: draft.scope,
      level: "hypothesis",
      citations: [imported.observations[0]?.id],
    },
  ]);
  expect(imported.citations.map((citation) => citation.status)).toEqual(["present"]);
});
