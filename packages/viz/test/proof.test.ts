import { buildIndex, type CaseFile, type CaseIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type Proof,
  type ProofProjection,
  projectProof,
  proofLabel,
} from "../src/projections/proof";

const evidenceOf = (proof: Proof | undefined) => proof?.groups.flatMap((g) => g.evidence) ?? [];

describe("projectProof on the launch desk", () => {
  let files: CaseFile[];
  let index: CaseIndex;
  let projection: ProofProjection;
  beforeAll(async () => {
    files = await generateLaunchDesk(1);
    index = buildIndex(files);
    projection = projectProof(index);
  }, 60_000);

  it("lists every hypothesis and claim once", () => {
    const expected = ["hypothesis", "claim"].flatMap((kind) => [
      ...(index.nodesByKind.get(kind as "claim") ?? []),
    ]);
    expect(expected.length).toBeGreaterThan(40);
    expect(projection.proofs.map(({ id }) => id).sort()).toEqual(expected.sort());
    expect(projection.byId.size).toBe(expected.length);
  });

  it("counts an observation once, however many files link it", () => {
    const links = index.graph
      .inEdges("hypothesis:HYP-001")
      .filter((edge) => index.graph.getEdgeAttribute(edge, "kind") === "supports");
    expect(links.length).toBeGreaterThan(3);
    const proof = projection.byId.get("hypothesis:HYP-001");
    expect(proof?.supports.total).toBe(3);
    const side = (name: string) =>
      proof?.groups.filter((g) => g.side === name).flatMap((g) => g.evidence.map(({ id }) => id));
    // HYP-001's own frontmatter lists these.
    expect(side("for")?.sort()).toEqual(
      ["OBS-012", "OBS-024", "OBS-036"].map((id) => `observation:${id}`),
    );
    expect(side("against")?.sort()).toEqual(
      ["OBS-010", "OBS-020", "OBS-030", "OBS-040"].map((id) => `observation:${id}`),
    );
  });

  it("shows every citation that points at nothing as a gap", () => {
    const { graph } = index;
    let broken = 0;
    graph.forEachEdge((_edge, { kind }, from, to) => {
      const target = graph.getNodeAttributes(to);
      if (kind !== "cites" || target.kind !== "unresolved") return;
      if (graph.getNodeAttribute(from, "kind") !== "claim") return;
      broken++;
      const found = evidenceOf(projection.byId.get(from)).find(({ id }) => id === to);
      expect(found).toMatchObject({ state: "gap", tier: null, missing: [target.target] });
    });
    expect(broken).toBeGreaterThan(5);
  });

  it("keeps the two sides and the tiers in lists of their own", () => {
    for (const { groups } of projection.proofs) {
      const keys = groups.map(({ side, tier }) => `${side} ${tier}`);
      expect(new Set(keys).size).toBe(keys.length);
      for (const { tier, evidence } of groups)
        expect(evidence.every((each) => each.tier === tier)).toBe(true);
    }
  });

  it("puts what is missing first on each side, and gaps first in each list", () => {
    for (const { groups } of projection.proofs) {
      for (const side of ["for", "against"] as const) {
        const tiers = groups.filter((g) => g.side === side).map(({ tier }) => tier);
        expect(tiers.lastIndexOf(null)).toBeLessThanOrEqual(0);
      }
      for (const { evidence } of groups) {
        const gaps = evidence.map(({ state }) => Number(state === "gap"));
        expect(gaps).toEqual([...gaps].sort((a, b) => b - a));
      }
    }
  });

  it("puts the weakest first in each list", () => {
    const hypotheses = projection.proofs.filter(({ kind }) => kind === "hypothesis");
    const gaps = hypotheses.map(({ gaps }) => gaps);
    expect(gaps).toEqual([...gaps].sort((a, b) => b - a));
    expect(projection.proofs.slice(0, hypotheses.length)).toEqual(hypotheses);
  });

  it("is the same whatever order the files load in", () => {
    expect(projectProof(buildIndex([...files].reverse())).proofs).toEqual(projection.proofs);
  }, 30_000);
});

describe("projectProof on small notes", () => {
  const SIGNATURE =
    "NC9MAw9q2b9mvAZD7ateVLaZzVReJgbgxaJKLraSwQqTgQLcKdcCLFhJACJ8rYxnZH5z3rBLjD33UsMJs6UzqaB";
  const transaction: CaseFile = {
    path: "entities/transactions/TX-001.md",
    content: `---\ntype: transaction\nid: TX-001\nsignature: "${SIGNATURE}"\n---\n\n# TX-001\n`,
  };
  const observation = (id: string, status: string | null, body: string): CaseFile => ({
    path: `observations/${id}.md`,
    content: `---\ntype: observation\nid: ${id}\n${status ? `status: ${status}\n` : ""}---\n\n# ${id}: seen\n\n${body}\n`,
  });
  const claim = (id: string, ...links: string[]) =>
    `> [!claim observed 0.8] It happened. Receipts: ${links.map((l) => `[[${l}]]`).join(" ")}\n> ^${id}\n`;
  const hypothesis = (supports: string[]): CaseFile => ({
    path: "hypotheses/HYP-001.md",
    content: `---\ntype: hypothesis\nid: HYP-001\nstatus: open\nconfidence: 0.5\nsupports: ${JSON.stringify(supports)}\ncontradicts: []\n---\n\n# One crew\n`,
  });
  const stateOf = (files: CaseFile[], id: string) =>
    evidenceOf(projectProof(buildIndex(files)).byId.get("hypothesis:HYP-001")).find(
      (each) => each.id === `observation:${id}`,
    )?.state;

  it("is backed only when checked, with its receipts in the case", () => {
    const cited = claim("c1", SIGNATURE);
    const base = [transaction, hypothesis(["OBS-001"])];
    expect(stateOf([...base, observation("OBS-001", "verified", cited)], "OBS-001")).toBe("backed");
    expect(stateOf([...base, observation("OBS-001", "draft", cited)], "OBS-001")).toBe("unchecked");
    expect(stateOf([...base, observation("OBS-001", null, cited)], "OBS-001")).toBe("unchecked");
    expect(stateOf([...base, observation("OBS-001", "verified", "")], "OBS-001")).toBe("gap");
    const half = claim("c1", SIGNATURE, "OBS-404");
    expect(stateOf([...base, observation("OBS-001", "verified", half)], "OBS-001")).toBe("gap");
  });

  it("takes the claims of every note that defines the observation", () => {
    const again = observation("OBS-001", "verified", claim("c2", "OBS-404"));
    const files = [
      transaction,
      hypothesis(["OBS-001"]),
      observation("OBS-001", "verified", claim("c1", SIGNATURE)),
      { ...again, path: "observations/second/OBS-001.md" },
    ];
    const [evidence] = evidenceOf(projectProof(buildIndex(files)).byId.get("hypothesis:HYP-001"));
    expect(evidence).toMatchObject({ state: "gap", missing: ["OBS-404"] });
    expect(evidence?.receipts).toHaveLength(1);
  });

  it("lists a hypothesis with nothing for it, and says so", () => {
    const [proof] = projectProof(buildIndex([hypothesis([])])).proofs;
    expect(proof).toMatchObject({ groups: [], supports: { total: 0, backed: 0 }, gaps: 0 });
  });
});

describe("proofLabel", () => {
  it("drops the closing receipts and the links' brackets, and keeps the words", () => {
    expect(proofLabel("They share a funder. Receipts: [[abc]] [[def]]")).toBe(
      "They share a funder.",
    );
    expect(proofLabel("[[WAL-001|The hub]] paid [[WAL-002]]")).toBe("The hub paid WAL-002");
    expect(proofLabel("Receipts: [[abc]]")).toBe("Receipts: [[abc]]");
  });
});
