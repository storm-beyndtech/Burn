import type { CaseIndex, EdgeKind } from "@burn/case-model";
import Graph from "graphology";
import { describe, expect, it } from "vitest";
import { backboneOf } from "./backbone";

/** An index with only what the backbone reads: the graph. */
function caseOf(links: readonly (readonly [string, string, EdgeKind?])[]) {
  const graph = new Graph({ multi: true });
  for (const [from, to, kind = "funds"] of links) {
    graph.mergeNode(from);
    graph.mergeNode(to);
    graph.addEdgeWithKey(`${from}>${to}`, from, to, { kind });
  }
  return { graph } as unknown as CaseIndex;
}

describe("backboneOf", () => {
  it("links each node to the least busy of those busier than itself, not to the hub of all", () => {
    // `all` touches everything; `desk` has its own three wallets.
    const wallets = ["w1", "w2", "w3"];
    const others = ["o1", "o2", "o3", "o4"];
    const chosen = backboneOf(
      caseOf([
        ...wallets.map((wallet) => ["desk", wallet] as const),
        ...[...wallets, ...others, "desk"].map((each) => ["all", each] as const),
      ]),
    );
    expect([...chosen].sort()).toEqual(
      [...others.map((o) => `all>${o}`), "all>desk", ...wallets.map((w) => `desk>${w}`)].sort(),
    );
  });

  it("hangs a wallet from the one that funds it, not from one it only signs with", () => {
    const busy = Array.from({ length: 6 }, (_, i) => `x${i}`);
    const chosen = backboneOf(
      caseOf([
        ["funder", "wallet"],
        ...busy.slice(0, 3).map((each) => ["funder", each] as const),
        ["wallet", "signer", "cosigns"],
        ...busy.slice(3).map((each) => ["signer", each, "cosigns"] as const),
      ]),
    );
    expect(chosen.has("funder>wallet")).toBe(true);
  });

  it("makes one tree of each part of the case, whatever its size", () => {
    for (const size of [30, 6_000]) {
      const part = (name: string) =>
        Array.from(
          { length: size },
          (_, i) => [`${name}${i + 1}`, `${name}${Math.floor(i / 7)}`] as const,
        );
      const across = part("a").map(([from], i) => [from, `a${(i * 31) % size}`] as const);
      const links = [...part("a"), ...part("b"), ...across.filter(([from, to]) => from !== to)];
      const index = caseOf([...new Map(links.map((link) => [link.join(">"), link])).values()]);
      expect(backboneOf(index).size).toBe(index.graph.order - 2);
    }
  });

  it("makes trees: fewer links than nodes, no node left out, no link to itself", () => {
    const links = Array.from({ length: 200 }, (_, i) => [`n${i}`, `n${(i * i + 7) % 60}`] as const);
    const index = caseOf(links.filter(([from, to], i) => from !== to || i % 2 === 0));
    const chosen = backboneOf(index);
    expect(chosen.size).toBeLessThan(index.graph.order);
    const linked = new Set([...chosen].flatMap((link) => index.graph.extremities(link)));
    index.graph.forEachNode((node) => {
      const others = index.graph.neighbors(node).filter((other) => other !== node);
      expect(linked.has(node)).toBe(others.length > 0);
    });
    for (const link of chosen) expect(index.graph.source(link)).not.toBe(index.graph.target(link));
  });
});
