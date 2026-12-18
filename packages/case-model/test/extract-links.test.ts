import { describe, expect, it } from "vitest";
import { parseClaimBlocks, parseWikilinks } from "../src/links/parse";

describe("parseWikilinks", () => {
  it("reads targets, aliases, headings, block ids and embeds with their positions", () => {
    const text =
      "See [[WAL-001]] and [[OBS-002#Evidence|the evidence]].\n  ![[chart.png]] [[notes/a#^blk-1]]";
    expect(parseWikilinks(text)).toEqual([
      { target: "WAL-001", embed: false, line: 1, column: 5, raw: "[[WAL-001]]" },
      {
        target: "OBS-002",
        heading: "Evidence",
        alias: "the evidence",
        embed: false,
        line: 1,
        column: 21,
        raw: "[[OBS-002#Evidence|the evidence]]",
      },
      { target: "chart.png", embed: true, line: 2, column: 3, raw: "![[chart.png]]" },
      {
        target: "notes/a",
        block: "blk-1",
        embed: false,
        line: 2,
        column: 18,
        raw: "[[notes/a#^blk-1]]",
      },
    ]);
  });

  it("ignores links in fenced and inline code, and links into the same note", () => {
    const text = "```\n[[in-fence]]\n```\n`[[inline]]` [[real]] [[#here]]\n~~~md\n[[tilde]]\n~~~";
    expect(parseWikilinks(text).map((link) => [link.target, link.line, link.column])).toEqual([
      ["real", 4, 14],
    ]);
  });

  it("counts lines from where the body starts", () => {
    expect(parseWikilinks("[[a]]", 7)[0]).toMatchObject({ line: 7, column: 1 });
  });

  it("keeps right-to-left targets as written", () => {
    expect(parseWikilinks("المحفظة [[WAL-003]] → hub")[0]).toMatchObject({
      target: "WAL-003",
      column: 9,
    });
  });
});

describe("parseClaimBlocks", () => {
  const note = [
    "# OBS-001",
    "",
    "> [!claim observed 0.90] [[WAL-001]] funds three creators.",
    "> Receipts: [[sig-a]] [[sig-b]]",
    "> ^clm-001",
    "",
    "> [!claim hypothesis 0.2] No block id here.",
    "",
    "> [!claim confirmed 0.9] Not a tier.",
    "",
    "> [!claim observed 1.5] Not a confidence.",
  ].join("\n");

  it("reads tier, confidence, block id, text and cited links with positions", () => {
    const [first, second] = parseClaimBlocks(note);
    expect(first).toMatchObject({
      tier: "observed",
      confidence: 0.9,
      blockId: "clm-001",
      text: "[[WAL-001]] funds three creators. Receipts: [[sig-a]] [[sig-b]]",
      line: 3,
      column: 3,
      endLine: 5,
    });
    expect(first?.links.map((link) => [link.target, link.line, link.column])).toEqual([
      ["WAL-001", 3, 26],
      ["sig-a", 4, 13],
      ["sig-b", 4, 23],
    ]);
    expect(second).toMatchObject({
      tier: "hypothesis",
      confidence: 0.2,
      blockId: null,
      line: 7,
      endLine: 7,
    });
  });

  it("leaves a callout with an unknown tier or an impossible confidence as text", () => {
    expect(parseClaimBlocks(note)).toHaveLength(2);
  });
});
