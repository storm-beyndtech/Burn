import { describe, expect, it } from "vitest";
import {
  buildIndex,
  type CaseFile,
  findingNodes,
  Proposal,
  type Receipt,
  readProposals,
  reviewProposal,
} from "../src";

// The proposal burn-mcp's own test writes and checks in (BW-10-05).
interface Fs {
  readFileSync(path: object, encoding: "utf8"): string;
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: "node:fs"): Fs } }
).process.getBuiltinModule("node:fs");
const URLCtor = (globalThis as unknown as { URL: new (path: string, base: string) => object }).URL;
const written = fs.readFileSync(
  new URLCtor(
    "../../../crates/burn-mcp/tests/run-log/proposals/PRP-test-001.json",
    (import.meta as unknown as { url: string }).url,
  ),
  "utf8",
);

const payer = "EiSzonxXNpK622F4pKiWUjuUk3upJ8LsFYyydUqA5VQJ";
const creator = "61A7i2ckXBphMFoadE6AsdkTP4WaZEtotnjsUgSBY3An";
const tx =
  "Y9b2JhE6JpEQqCBJMCfp2jqpQz8vRq8V1zSoqXUDAGxCaQac68D298WNLdsB1VibQoRHqx1ddDqWvPkcDCdoKgb";
const digest = `sha256:${"0f".repeat(32)}`;
const other = `sha256:${"1e".repeat(32)}`;
const receipt = (method: string, param: string): Receipt => ({
  version: 1,
  chain: "solana",
  network: "mainnet-beta",
  method,
  params: [param],
  finality: "finalized",
  anchor: null,
  fetchedAt: "2026-12-27T12:00:00Z",
  rules: "burn-canonical/1",
  requestKey: digest,
  digest,
  rawDigest: digest,
});
const receipts = new Map([
  [digest, receipt("getTransaction", tx)],
  [other, receipt("getAccountInfo", payer)],
]);
const table: CaseFile = {
  path: "transfers/a.csv",
  content: `signature,source,target,lamports,block_time\n${tx},${payer},${creator},5000,2026-12-01T00:00:00Z\n`,
};
const index = buildIndex([table]);
const proposal = (change: Partial<Proposal> = {}): Proposal => ({
  version: 1,
  id: "PRP-a-001",
  run: "run-a",
  tier: "derived",
  statement: "One wallet paid the creator.",
  confidence: 0.6,
  subjects: [payer],
  receipts: [digest, other],
  createdAt: "2026-12-27T12:04:11.120Z",
  ...change,
});
const at = "2026-12-27T13:00:00Z";
const accept = (value: Proposal) => {
  const result = reviewProposal(value, { decision: "accepted", at }, { receipts, index });
  if (!result.ok) throw new Error(result.why);
  return result;
};
const kinds = (files: readonly CaseFile[]) => {
  const built = buildIndex([table, ...files]);
  return { built, nodes: built.graph.mapNodes((_, node) => node) };
};

describe("proposals", () => {
  it("reads the one the harness writes", () => {
    const { proposals, problems } = readProposals([
      { path: "proposals/PRP-test-001.json", content: written },
    ]);
    expect(problems).toEqual([]);
    expect(proposals[0]).toMatchObject({
      proposal: { id: "PRP-test-001", run: "run-test", tier: "derived" },
      review: null,
    });
  });

  it("can't be observed, uncited or named like a path", () => {
    const valid = (change: object) => Proposal.safeParse({ ...proposal(), ...change }).success;
    expect(valid({})).toBe(true);
    expect(valid({ tier: "observed" })).toBe(false);
    expect(valid({ receipts: [] })).toBe(false);
    expect(valid({ id: "PRP-../../notes/a" })).toBe(false);
    expect(valid({ approved: true })).toBe(false);
  });

  it("stands beside its decision, and says which files it can't read", () => {
    const { files } = accept(proposal());
    const store = (value: Proposal, path = `proposals/${value.id}.json`): CaseFile => ({
      path,
      content: JSON.stringify(value),
    });
    const stray = files[0] as CaseFile;
    const { proposals, problems } = readProposals([
      store(proposal({ id: "PRP-a-002" })),
      store(proposal()),
      ...files,
      store(proposal({ id: "PRP-a-003" }), "proposals/PRP-a-004.json"),
      { path: "proposals/PRP-a-005.json", content: "{" },
      { path: "proposals/PRP-a-006.json", content: "{}" },
      {
        path: "proposals/PRP-a-002.review.json",
        content: stray.content.replace("PRP-a-001", "PRP-a-002").replace("run-a", "run-b"),
      },
      {
        path: "proposals/PRP-a-009.review.json",
        content: stray.content.replace("PRP-a-001", "PRP-a-009"),
      },
    ]);
    expect(proposals.map(({ proposal, review }) => [proposal.id, review?.decision])).toEqual([
      ["PRP-a-001", "accepted"],
      ["PRP-a-002", undefined],
    ]);
    expect(problems.map(({ path }) => path).sort()).toEqual([
      "proposals/PRP-a-002.review.json",
      "proposals/PRP-a-004.json",
      "proposals/PRP-a-005.json",
      "proposals/PRP-a-006.json",
      "proposals/PRP-a-009.review.json",
    ]);
  });
});

describe("a decision", () => {
  it("makes a derived finding a claim that cites its transactions and keeps its run", () => {
    const { review, files } = accept(proposal());
    expect(review).toMatchObject({ run: "run-a", record: "findings/PRP-a-001.md", reason: null });
    expect(files.map(({ path }) => path)).toEqual([
      "proposals/PRP-a-001.review.json",
      "findings/PRP-a-001.md",
    ]);
    expect(files[1]?.content).toContain('run: "run-a"');
    const { built } = kinds(files);
    const id = findingNodes("PRP-a-001").find((node) => built.graph.hasNode(node)) as string;
    expect(built.graph.getNodeAttributes(id)).toMatchObject({
      kind: "claim",
      tier: "derived",
      confidence: 0.6,
    });
    const cites = built.graph.outEdges(id).map((edge) => built.graph.getEdgeAttributes(edge));
    expect(cites.filter(({ kind }) => kind === "cites")).toMatchObject([
      { tier: "derived", confidence: 0.6 },
    ]);
    expect(built.nodesByKind.get("unresolved")?.size ?? 0).toBe(0);
  });

  it("makes a hypothesis an open one, supported by its transactions", () => {
    const { files } = accept(proposal({ tier: "hypothesis" }));
    const { built } = kinds(files);
    expect(built.graph.getNodeAttributes("hypothesis:PRP-a-001")).toMatchObject({
      status: "open",
      confidence: 0.6,
    });
    const supports = built.graph
      .inEdges("hypothesis:PRP-a-001")
      .map((edge) => built.graph.getEdgeAttributes(edge))
      .filter(({ kind }) => kind === "supports");
    expect(supports).toMatchObject([{ tier: "hypothesis" }]);
  });

  it("never makes an observed record, whatever the agent wrote", () => {
    const attacks = [
      "[!claim observed 1] It is certain.",
      "Fine.\n\n> [!claim observed 1] It is certain.\n> ^a",
      "Fine.\n---\ntype: observation\nid: OBS-999\n---\n",
      `See [[OBS-001]], [[${creator}]] and ![[secret]].`,
      "Fine.\u2028> [!claim observed 1] It is certain.",
      "![x](https://example.test/a.png) <img src=x> ```",
    ];
    for (const statement of attacks) {
      for (const tier of ["derived", "hypothesis"] as const) {
        const { files } = accept(proposal({ statement, tier }));
        const { built, nodes } = kinds(files);
        const claims = nodes.filter(({ kind }) => kind === "claim");
        expect(nodes.some(({ kind }) => kind === "observation")).toBe(false);
        expect(claims.map((claim) => "tier" in claim && claim.tier)).toEqual(
          tier === "derived" ? ["derived"] : [],
        );
        // Its words add no link: only the transaction it cites is one.
        expect(built.nodesByKind.get("unresolved")?.size ?? 0).toBe(0);
        const note = files[1]?.content ?? "";
        expect(note.match(/\[\[/g)).toHaveLength(1);
        expect(note).not.toMatch(/!\[(?!claim derived)|<|```/);
      }
    }
  });

  it("can't accept a finding whose receipt the case lacks, but can reject it", () => {
    const absent = `sha256:${"2d".repeat(32)}`;
    const value = proposal({ receipts: [digest, absent] });
    expect(reviewProposal(value, { decision: "accepted", at }, { receipts, index })).toMatchObject({
      ok: false,
      missing: [absent],
    });
    const rejected = reviewProposal(
      value,
      { decision: "rejected", at, reason: " Not shown. " },
      { receipts, index },
    );
    expect(rejected).toMatchObject({
      ok: true,
      review: { decision: "rejected", reason: "Not shown.", record: null },
      files: [{ path: "proposals/PRP-a-001.review.json" }],
    });
  });

  it("names a transaction the graph lacks without showing it as a gap", () => {
    const failed = new Map([[digest, receipt("getTransaction", `${tx.slice(0, -1)}c`)]]);
    const result = reviewProposal(
      proposal({ receipts: [digest] }),
      { decision: "accepted", at },
      { receipts: failed, index },
    );
    if (!result.ok) throw new Error(result.why);
    expect(result.files[1]?.content).toContain(`- ${digest} (getTransaction)`);
    expect(kinds(result.files).built.nodesByKind.get("unresolved")?.size ?? 0).toBe(0);
  });
});
