import { beforeAll, describe, expect, it } from "vitest";
import {
  buildIndex,
  type CaseIndex,
  FlowCase,
  type GraphEdgeOf,
  importFlowCase,
  isReported,
} from "../src";

// The real Coinbase Christmas Day case (ADR-046). The file is private case data, so it is never in
// the repo (AGENTS.md, Safety): this reads it from `cases/`, which git ignores. Without it every
// check here is skipped, and the output says so.
const FILE = "cases/coinbase-christmas-2026-case.json";

interface Platform {
  process: {
    stderr: { write(text: string): void };
    getBuiltinModule(id: "node:fs"): {
      existsSync(path: object): boolean;
      readFileSync(path: object, encoding: "utf8"): string;
    };
  };
  URL: new (path: string, base: string) => object;
}
const { process, URL: At } = globalThis as unknown as Platform;
const fs = process.getBuiltinModule("node:fs");
const path = new At(`../../../${FILE}`, (import.meta as unknown as { url: string }).url);
const here = fs.existsSync(path);
if (!here)
  process.stderr.write(`\nSKIPPED: the Coinbase Christmas Day totals. ${FILE} isn't here.\n\n`);

const CHRISTMAS = "2026-12-25";
const CLUSTER = "Cluster wallet";
const UNLABELLED = "0xbf2f1213f47e76f1c1d9b7a536f2cb8b347d59b4";

describe.skipIf(!here)(`the Coinbase Christmas Day case (${FILE})`, () => {
  let raw: { cluster_wallets: string[]; edges: { event_ids: string[]; count: number }[] };
  let flow: FlowCase;
  let index: CaseIndex;
  let funds: GraphEdgeOf<"funds">[];
  const part = (id: string) => {
    const node = index.graph.getNodeAttributes(id);
    return node.kind === "wallet" ? (node.part ?? "") : "";
  };
  const sum = (edges: GraphEdgeOf<"funds">[]) =>
    edges.reduce((total, { amount }) => total + amount.units, 0n);
  const onChristmas = (edge: GraphEdgeOf<"funds">) => edge.firstSeen?.startsWith(CHRISTMAS);
  const labelled = (asset: string) =>
    funds.filter(
      (edge) =>
        onChristmas(edge) &&
        edge.amount.asset === asset &&
        part(edge.from) === "Labelled Coinbase" &&
        part(edge.to) === CLUSTER,
    );

  beforeAll(() => {
    raw = JSON.parse(fs.readFileSync(path, "utf8"));
    flow = FlowCase.parse(raw);
    index = buildIndex(importFlowCase(raw));
    funds = index.graph
      .mapEdges((_, edge) => edge)
      .filter((edge): edge is GraphEdgeOf<"funds"> => edge.kind === "funds");
  });

  it("is read whole: 95 addresses, 461 transfers, each with its transaction", () => {
    expect(index.problems).toEqual([]);
    expect(index.nodesByKind.get("unresolved") ?? new Set()).toEqual(new Set());
    expect(flow.nodes).toHaveLength(95);
    expect(funds).toHaveLength(461);
    expect(funds.filter(isReported)).toEqual([]);
    expect(new Set(funds.map((edge) => edge.tx))).toEqual(
      new Set(flow.events.map((event) => event.tx)),
    );
    // Its 182 summed flows count each event once.
    expect(raw.edges).toHaveLength(182);
    expect(raw.edges.flatMap((edge) => edge.event_ids).sort()).toEqual(
      flow.events.map((event) => event.id).sort(),
    );
  });

  it("has 27 cluster wallets", () => {
    const addresses = [...(index.nodesByKind.get("wallet") ?? [])]
      .filter((id) => part(id) === CLUSTER)
      .map((id) => id.split(":")[2]);
    expect(raw.cluster_wallets).toHaveLength(27);
    expect(new Set(addresses)).toEqual(new Set(raw.cluster_wallets));
  });

  it("has 74,782,825.607 USDC and 81.364 cbBTC from labelled Coinbase sources on 25 December", () => {
    expect(sum(labelled("USDC"))).toBe(74_782_825_607_000n);
    expect(sum(labelled("cbBTC"))).toBe(8_136_400_000n);
    expect(labelled("USDC").every((edge) => edge.amount.decimals === 6)).toBe(true);
    expect(labelled("cbBTC").every((edge) => edge.amount.decimals === 8)).toBe(true);
  });

  it("has 22 large ETH forwards of 38,191.939298 ETH", () => {
    const wei = 10n ** 18n;
    const large = funds.filter(
      ({ from, amount }) =>
        part(from) === CLUSTER && amount.asset === "ETH" && amount.units > 1n * wei,
    );
    expect(large).toHaveLength(22);
    expect(large.every((edge) => edge.amount.decimals === 18)).toBe(true);
    // As the article cuts it, to six places.
    expect(sum(large) / 10n ** 12n).toBe(38_191_939_298n);
    expect(new Set(large.map((edge) => edge.to)).size).toBe(22);
  });

  it("has 6 DAI forwards of 18,682,075.0258 DAI", () => {
    const dai = funds.filter(
      ({ from, amount }) => part(from) === CLUSTER && amount.asset === "DAI",
    );
    expect(dai).toHaveLength(6);
    expect(dai.every((edge) => edge.amount.decimals === 18)).toBe(true);
    expect(sum(dai) / 10n ** 14n).toBe(186_820_750_258n);
  });

  it("keeps the unlabelled Base source out of the labelled ones", () => {
    const node = index.graph.getNodeAttributes(`wallet:base:${UNLABELLED}`);
    expect(node).toMatchObject({ part: "Unlabelled source" });
    expect(node.label).toMatch(/^Unlabelled 0xbf2f…59b4/);
    const sent = funds.filter(
      (edge) => onChristmas(edge) && edge.from === `wallet:base:${UNLABELLED}`,
    );
    expect(sum(sent)).toBe(385_919_088_000n);
  });

  it("keeps dust apart: every lookalike's transfers, and none worth a cent", () => {
    const dust = funds.filter((edge) => edge.dust);
    const lookalike = funds.filter(
      (edge) => part(edge.from) === "Lookalike" || part(edge.to) === "Lookalike",
    );
    expect(dust.map(({ id }) => id).sort()).toEqual(lookalike.map(({ id }) => id).sort());
    for (const { amount } of dust)
      expect(amount.units * 100n).toBeLessThan(10n ** BigInt(amount.decimals));
  });

  it("keeps a chain's wallet its own: 111 of them, from 95 addresses", () => {
    expect(index.nodesByKind.get("wallet")?.size).toBe(111);
  });

  it("places every milestone at its transaction and every post as a statement", () => {
    const { graph, nodesByKind } = index;
    const observations = [...(nodesByKind.get("observation") ?? [])];
    expect(observations).toHaveLength(11);
    for (const id of observations) {
      const note = `note:${graph.getNodeAttributes(id).source.file}`;
      const cited = graph
        .filterOutEdges(note, (_, { kind }) => kind === "cites")
        .map((edge) => graph.getNodeAttributes(graph.target(edge)).kind);
      expect(cited, id).toEqual(["tx"]);
    }
    const statements = graph.filterNodes((_, node) => node.kind === "note" && !!node.statement);
    expect(statements).toHaveLength(6);
  });
});
