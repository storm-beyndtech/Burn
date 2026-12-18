import { describe, expect, it } from "vitest";
import {
  exportPreparedCaseV2,
  type ImportedCase,
  importPreparedCaseV2,
  type PreparedCaseErrorCode,
  type PreparedCaseV2Files,
  sha256Hex,
} from "../src";

// case-model carries no Node or DOM types (it's framework-free), so the test reaches the few
// runtime globals it needs through one narrowly typed view of globalThis.
const host = globalThis as unknown as {
  process: { getBuiltinModule(id: "node:fs"): { readFileSync(path: object): Uint8Array } };
  URL: new (path: string, base: string | object) => object;
  TextEncoder: new () => { encode(text: string): Uint8Array };
  TextDecoder: new () => { decode(bytes: Uint8Array): string };
};
const fs = host.process.getBuiltinModule("node:fs");
const here = (import.meta as unknown as { url: string }).url;

const fixture = (name: string): PreparedCaseV2Files => {
  const dir = new host.URL(`./fixtures/prepared-case-v2/${name}/`, here);
  return {
    manifest: new Uint8Array(fs.readFileSync(new host.URL("case.json", dir))),
    evidence: new Uint8Array(fs.readFileSync(new host.URL("evidence.json", dir))),
  };
};

const encode = (text: string) => new host.TextEncoder().encode(text);
const decode = (bytes: Uint8Array) => new host.TextDecoder().decode(bytes);
const json = (bytes: Uint8Array) => JSON.parse(decode(bytes));

/** A case whose manifest matches the given evidence, so the import reaches evidence validation. */
async function caseWith(evidence: unknown): Promise<PreparedCaseV2Files> {
  const bytes = encode(`${JSON.stringify(evidence, null, 2)}\n`);
  const manifest = { version: 2, id: "case-x", revision: "r1", sha256: await sha256Hex(bytes) };
  return { manifest: encode(JSON.stringify(manifest)), evidence: bytes };
}

async function refusal(files: PreparedCaseV2Files): Promise<PreparedCaseErrorCode> {
  try {
    await importPreparedCaseV2(files);
  } catch (error) {
    expect(error).toMatchObject({ name: "PreparedCaseError" });
    return (error as { code: PreparedCaseErrorCode }).code;
  }
  throw new Error("the case was accepted");
}

const launch = fixture("synthetic-launch");
const launchEvidence = json(launch.evidence);
const launchManifest = json(launch.manifest);

describe("importPreparedCaseV2", () => {
  it("maps the manifest to a Case with its checksum intact", async () => {
    const imported = await importPreparedCaseV2(launch);
    expect(imported.case).toEqual({
      id: "case-synthetic-launch",
      title: "case-synthetic-launch",
      revision: "r3",
      checksum: { algorithm: "sha256", file: "evidence.json", value: launchManifest.sha256 },
      sourceFolders: [],
    });
    expect(await sha256Hex(launch.evidence)).toBe(imported.case.checksum.value);
  });

  it("keeps every record as an observation, field for field", async () => {
    const imported = await importPreparedCaseV2(launch);
    expect(imported.observations).toEqual(launchEvidence.records);
    expect(imported.observations[3]).not.toHaveProperty("excerpt");
  });

  it("keeps every claim with its citations in order", async () => {
    const imported = await importPreparedCaseV2(launch);
    expect(imported.claims).toEqual(launchEvidence.claims);
    expect(imported.claims.map((claim) => claim.level)).toEqual([
      "observed",
      "derived",
      "hypothesis",
    ]);
  });

  it("makes one citation per citation of a claim and keeps missing ones visible", async () => {
    const { citations } = await importPreparedCaseV2(launch);
    const cited = launchEvidence.claims.flatMap(
      (claim: { citations: string[] }) => claim.citations,
    );
    expect(citations.map((citation) => citation.observation)).toEqual(cited);
    expect(citations.filter((citation) => citation.status === "missing")).toEqual([
      {
        id: "finding-2#1",
        claim: "finding-2",
        observation: "SRC-0000000000000000",
        position: 1,
        status: "missing",
      },
    ]);
    // A record cited twice keeps both citations.
    expect(
      citations.filter((citation) => citation.claim === "finding-2").map((c) => c.position),
    ).toEqual([0, 1, 2]);
    // A claim with no citations has none here: its gap is the empty list itself.
    expect(citations.some((citation) => citation.claim === "finding-3")).toBe(false);
  });

  it("round-trips the fixture byte for byte", async () => {
    const exported = await exportPreparedCaseV2(await importPreparedCaseV2(launch));
    expect(decode(exported.evidence)).toBe(decode(launch.evidence));
    expect(decode(exported.manifest)).toBe(decode(launch.manifest));
    expect(await importPreparedCaseV2(exported)).toEqual(await importPreparedCaseV2(launch));
  });

  it("refuses evidence whose bytes changed", async () => {
    const evidence = new Uint8Array(launch.evidence);
    evidence[evidence.length - 3] = 0x20;
    expect(await refusal({ ...launch, evidence })).toBe("changed");
  });

  it("hashes the exact bytes, not a parsed copy", async () => {
    const reformatted = encode(JSON.stringify(launchEvidence));
    expect(await refusal({ ...launch, evidence: reformatted })).toBe("changed");
  });

  it.each([
    ["version 1", { ...launchManifest, version: 1 }],
    ["a blank id", { ...launchManifest, id: "  " }],
    ["no revision", { ...launchManifest, revision: undefined }],
    ["an uppercase digest", { ...launchManifest, sha256: launchManifest.sha256.toUpperCase() }],
    ["an unknown field", { ...launchManifest, title: "Launch" }],
  ])("refuses a manifest with %s", async (_, manifest) => {
    expect(await refusal({ ...launch, manifest: encode(JSON.stringify(manifest)) })).toBe(
      "invalid",
    );
  });

  const record = { id: "SRC-1", title: "a.md", source: "notes/a.md" };
  const claim = { id: "c-1", statement: "s", scope: "x", level: "observed", citations: ["SRC-1"] };
  it.each([
    ["no claims", { records: [record], claims: [] }],
    ["a repeated record id", { records: [record, record], claims: [claim] }],
    ["a repeated claim id", { records: [record], claims: [claim, claim] }],
    ["a blank excerpt", { records: [{ ...record, excerpt: " " }], claims: [claim] }],
    ["an unknown level", { records: [record], claims: [{ ...claim, level: "confirmed" }] }],
    ["a blank citation", { records: [record], claims: [{ ...claim, citations: [""] }] }],
    ["a blank correction", { records: [record], claims: [{ ...claim, correction: "" }] }],
    ["an unknown field", { records: [{ ...record, url: "https://x" }], claims: [claim] }],
    ["no records array", { claims: [claim] }],
  ])("refuses evidence with %s", async (_, evidence) => {
    expect(await refusal(await caseWith(evidence))).toBe("invalid");
  });

  it("accepts the smallest valid case", async () => {
    const imported = await importPreparedCaseV2(
      await caseWith({ records: [record], claims: [claim] }),
    );
    expect(imported.citations).toEqual([
      { id: "c-1#0", claim: "c-1", observation: "SRC-1", position: 0, status: "present" },
    ]);
  });

  it("refuses bytes that aren't UTF-8 JSON", async () => {
    const evidence = new Uint8Array([0xff, 0xfe, 0x7b, 0x7d]);
    const manifest = encode(
      JSON.stringify({ version: 2, id: "x", revision: "r", sha256: await sha256Hex(evidence) }),
    );
    expect(await refusal({ manifest, evidence })).toBe("invalid");
    expect(await refusal({ ...launch, manifest: encode("{") })).toBe("invalid");
  });
});

describe("exportPreparedCaseV2", () => {
  it.each([
    ["a title of its own", (c: ImportedCase) => ({ ...c.case, title: "Launch desk" })],
    ["source folders", (c: ImportedCase) => ({ ...c.case, sourceFolders: ["notes"] })],
  ])("refuses a case with %s, which v2 can't hold", async (_, change) => {
    const imported = await importPreparedCaseV2(launch);
    await expect(
      exportPreparedCaseV2({ ...imported, case: change(imported) }),
    ).rejects.toMatchObject({
      code: "unrepresentable",
    });
  });
});
