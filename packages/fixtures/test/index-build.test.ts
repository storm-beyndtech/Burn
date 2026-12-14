import { buildIndex, buildIndexSliced, type CaseIndex, sha256Hex } from "@burn/case-model";
import { beforeAll, describe, expect, it } from "vitest";
import { type GeneratedFile, generateLaunchDesk } from "../scripts/generate";

// The build budget and the main-thread rule are checked in a real browser, against the worker
// (index-worker.browser.test.ts). Here: the graph's shape and that every build gives the same graph.

const encode = (text: string) =>
  new (
    globalThis as unknown as { TextEncoder: new () => { encode(t: string): Uint8Array } }
  ).TextEncoder().encode(text);
const digest = (index: CaseIndex) =>
  sha256Hex(
    encode(
      JSON.stringify([index.graph.export(), [...index.files]], (_, value) =>
        typeof value === "bigint" ? `${value}n` : value,
      ),
    ),
  );

let files: GeneratedFile[];
beforeAll(async () => {
  files = await generateLaunchDesk(1);
}, 60_000);

describe("the launch-desk index", () => {
  it("is the same graph every time, whole or in slices", async () => {
    const whole = await digest(buildIndex(files));
    expect(await digest(buildIndex([...files].reverse()))).toBe(whole);
    expect(await digest(await buildIndexSliced(files))).toBe(whole);
  }, 60_000);

  it("resolves the case's links and keeps its gaps", () => {
    const index = buildIndex(files);
    const unresolved = [...(index.nodesByKind.get("unresolved") ?? [])];
    // The only gaps are the receipts the fixture leaves missing on purpose: signatures it never holds.
    expect(unresolved.length).toBeGreaterThan(0);
    expect(unresolved.every((id) => /^unresolved:[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(id))).toBe(
      true,
    );
    expect(index.graph.inDegree("hypothesis:HYP-001")).toBeGreaterThan(5);
  }, 60_000);
});
