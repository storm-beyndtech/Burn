import { describe, expect, it } from "vitest";
import { createIncrementalIndex } from "../src/graph/incremental";
import { buildIndex, type CaseFile, resolveName } from "../src/graph/index";
import { createQueryApi } from "../src/graph/query";
import { nodeId } from "../src/graph/types";
import { unresolvedLinks } from "../src/graph/unresolved";

// BW-04-15: links to nothing are placeholders listed with every place that links to them, and
// resolve when the target appears. Synthetic case.

const observation = (id: string) =>
  `---\ntype: observation\nid: ${id}\nstatus: draft\n---\n# ${id}\n`;

const files: CaseFile[] = [
  { path: "notes/a.md", content: "# A\n\n[[OBS-007]] and [[Nowhere]]\n" },
  { path: "notes/b.md", content: "# B\n\nSee [[OBS-007]].\n\nAgain [[OBS-007|the relay]].\n" },
  { path: "observations/OBS-001.md", content: observation("OBS-001") },
];

describe("unresolvedLinks", () => {
  it("lists each link to nothing once, by name, with every place that links to it", () => {
    const links = unresolvedLinks(buildIndex(files));
    expect(links.map((link) => [link.id, link.name])).toEqual([
      ["unresolved:Nowhere", "Nowhere"],
      ["unresolved:OBS-007", "OBS-007"],
    ]);
    const [, obs7] = links;
    expect(obs7?.sources).toEqual([
      { file: "notes/a.md", line: 3, column: 1 },
      { file: "notes/b.md", line: 3, column: 5 },
      { file: "notes/b.md", line: 5, column: 7 },
    ]);
    expect(obs7?.edges).toHaveLength(3);
  });

  it("is empty when every link resolves", () => {
    expect(unresolvedLinks(buildIndex([files[2] as CaseFile]))).toEqual([]);
  });

  it("turns a placeholder into the real node when the target appears, keeping every edge", () => {
    const incremental = createIncrementalIndex(files);
    const { graph } = incremental.index;
    const before = unresolvedLinks(incremental.index).find((link) => link.name === "OBS-007");
    incremental.apply([
      { type: "added", path: "observations/OBS-007.md", content: observation("OBS-007") },
    ]);
    expect(unresolvedLinks(incremental.index).map((link) => link.name)).toEqual(["Nowhere"]);
    // The same three edges, each now ending at the observation.
    for (const edge of before?.edges ?? [])
      expect(graph.target(edge)).toBe(nodeId.observation("OBS-007"));
    // Besides its own note, the observation is reached by exactly those three links.
    const linking = graph
      .inEdges(nodeId.observation("OBS-007"))
      .filter((edge) => graph.source(edge) !== nodeId.note("observations/OBS-007.md"));
    expect(linking.sort()).toEqual([...(before?.edges ?? [])].sort());
  });

  it("brings the placeholder back when the target goes, and resolves it again when it returns", () => {
    const incremental = createIncrementalIndex(files);
    const original = unresolvedLinks(incremental.index);
    const target = { path: "observations/OBS-007.md", content: observation("OBS-007") };
    incremental.apply([{ type: "added", ...target }]);
    incremental.apply([{ type: "removed", path: target.path }]);
    expect(unresolvedLinks(incremental.index)).toEqual(original);
    incremental.apply([{ type: "added", ...target }]);
    expect(unresolvedLinks(incremental.index).map((link) => link.name)).toEqual(["Nowhere"]);
    // However it got here, the list is the one a fresh build gives.
    expect(unresolvedLinks(incremental.index)).toEqual(
      unresolvedLinks(buildIndex([...files, target])),
    );
  });

  it("resolves a name two things share by ADR-031's order, never leaving it unresolved", () => {
    const shared = buildIndex([
      // A record and a note both called OBS-001: the record wins.
      { path: "observations/OBS-001.md", content: observation("OBS-001") },
      { path: "drafts/OBS-001.md", content: "# Draft\n" },
      // Two notes called Desk: the shorter path wins.
      { path: "Desk.md", content: "# Desk\n" },
      { path: "archive/2026/Desk.md", content: "# Old desk\n" },
      { path: "notes/c.md", content: "# C\n\n[[OBS-001]] [[Desk]] [[desk]]\n" },
    ]);
    expect(unresolvedLinks(shared)).toEqual([]);
    expect(shared.graph.outNeighbors(nodeId.note("notes/c.md")).sort()).toEqual(
      [nodeId.observation("OBS-001"), nodeId.note("Desk.md")].sort(),
    );
  });
});

describe("the query API's unresolved list", () => {
  it("answers now and again when a placeholder comes or goes", () => {
    const incremental = createIncrementalIndex(files);
    const queries = createQueryApi(incremental.index);
    const seen: string[][] = [];
    queries.subscribe({ type: "unresolved" }, (links) => seen.push(links.map((link) => link.name)));
    expect(queries.unresolved()).toEqual(unresolvedLinks(incremental.index));
    queries.changed(
      incremental.apply([{ type: "changed", path: "notes/a.md", content: "# A\n\nNo links.\n" }]),
    );
    queries.changed(
      incremental.apply([
        { type: "added", path: "observations/OBS-007.md", content: observation("OBS-007") },
      ]),
    );
    // A change that touches no placeholder says nothing.
    queries.changed(
      incremental.apply([
        { type: "changed", path: "observations/OBS-001.md", content: observation("OBS-001") },
      ]),
    );
    // A placeholder the answer has never held still reaches it.
    queries.changed(
      incremental.apply([
        { type: "changed", path: "notes/a.md", content: "# A\n\n[[Elsewhere]]\n" },
      ]),
    );
    expect(seen).toEqual([["Nowhere", "OBS-007"], ["OBS-007"], [], ["Elsewhere"]]);
  });
});

describe("resolveName", () => {
  it("finds what a link to the name points at, and nothing for a name the case lacks", () => {
    const index = buildIndex(files);
    expect(resolveName(index, "OBS-001")).toBe("observation:OBS-001");
    expect(resolveName(index, "B")).toBe("note:notes/b.md");
    expect(resolveName(index, "notes/a.md")).toBe("note:notes/a.md");
    expect(resolveName(index, "OBS-007")).toBeUndefined();
  });
});
