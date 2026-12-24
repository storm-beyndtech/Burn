import { describe, expect, it } from "vitest";
import { extractNote, extractTransfers, isTransferTable } from "../src/graph/extract";
import { parseFrontmatter } from "../src/graph/extract/frontmatter";
import { buildIndex } from "../src/graph/index";
import {
  type GraphEdge,
  GraphEdge as GraphEdgeSchema,
  GraphNode,
  nodeId,
} from "../src/graph/types";
import { mentionLines } from "../src/links/parse";
import { decimalToUnits } from "../src/schema/chain";
import { Hypothesis } from "../src/schema/hypothesis";

// BW-04-19 (ADR-031): the conventions the conformance check found in real vaults, written here
// with synthetic keys. Real case data never enters the repo.
const hub = "6fc6XBh5fpoFXDAwvMPakBt8w9U13L7VxrSce2uFpi39";
const relay = "2b5NhFxybtLo5w4mPEqbx5CsfrA861cBYumvWnJ2uCoo";
const payer = "7biWg5uJmRLzerGHEz8tFd74uaMrNBf2MTeea6g6Cd9o";
const sigA =
  "2UrPAcs6DjVDJ25qB65sKnZRbfbYw8k8SdwcxPV6VYuGCGs2J1KXT22Za82pFPR7xNGjqKPGGNFJwQetxxFrmJUn";
const sigB =
  "6ZkzLsE3BTYxjSu23bX2kGKf9PDTmRTsXPB7LxUwQWPRQHXWp9JQBKYQjptq2ctKVykSNR8iKmx12J2D8BivTFk";
const wrappedSol = "So11111111111111111111111111111111111111112";

const valid = (out: ReturnType<typeof extractNote>) => {
  for (const node of out.nodes) expect(GraphNode.safeParse(node).success, node.id).toBe(true);
  for (const edge of out.edges) expect(GraphEdgeSchema.safeParse(edge).success, edge.id).toBe(true);
};
const messages = (out: ReturnType<typeof extractNote>) => out.problems.map((p) => p.message);
const ofKind = <K extends GraphEdge["kind"]>(edges: GraphEdge[], kind: K) =>
  edges.filter((edge): edge is Extract<GraphEdge, { kind: K }> => edge.kind === kind);

describe("frontmatter as real vaults write it", () => {
  it("reads block lists with each item's position, and keeps numbers as written", () => {
    const { fields } = parseFrontmatter(
      [
        "---",
        "amount: 0.918524820",
        "related_wallets:",
        '  - "[[WAL-009]]"',
        "  - WAL-008",
        "",
        "asset: SOL",
        "protocol_labels: []",
        "---",
      ].join("\n"),
    );
    expect(fields.get("amount")?.entries[0]?.value).toBe("0.918524820");
    expect(fields.get("related_wallets")?.entries).toEqual([
      { value: "[[WAL-009]]", line: 4, column: 5 },
      { value: "WAL-008", line: 5, column: 5 },
    ]);
    expect(fields.get("asset")?.value).toBe("SOL");
    expect(fields.get("protocol_labels")?.entries).toEqual([]);
  });
});

describe("decimalToUnits", () => {
  it("converts decimal SOL to exact lamports, with no floating point", () => {
    expect(decimalToUnits("0.918524820", 9)).toBe(918_524_820n);
    expect(decimalToUnits("20.0", 9)).toBe(20_000_000_000n);
    expect(decimalToUnits("-0.045920991", 9)).toBe(45_920_991n);
    expect(decimalToUnits("123456789012.123456789", 9)).toBe(123_456_789_012_123_456_789n);
  });

  it("refuses more places than the asset has, and anything that isn't a plain decimal", () => {
    expect(decimalToUnits("1.0000000001", 9)).toBeUndefined();
    expect(decimalToUnits("1e3", 9)).toBeUndefined();
    expect(decimalToUnits("~2.2", 9)).toBeUndefined();
    expect(decimalToUnits("", 9)).toBeUndefined();
  });
});

describe("records as real vaults write them", () => {
  const observation = (fields: string[], body = "") =>
    [
      "---",
      "type: observation",
      "id: OBS-001",
      ...fields,
      "---",
      "# OBS-001: A finding",
      body,
    ].join("\n");
  const read = (fields: string[]) => {
    const out = extractNote("observations/OBS-001.md", observation(fields));
    valid(out);
    const record = out.nodes.find((node) => node.kind === "observation");
    return { record, problems: messages(out) };
  };

  it("are always observed, with a status that says whether the reading was checked", () => {
    for (const status of ["verified", "cross-verified", "draft"] as const) {
      expect(read([`status: ${status}`])).toEqual({
        record: expect.objectContaining({ tier: "observed", status }),
        problems: [],
      });
    }
    expect(read([]).record).toMatchObject({ tier: "observed", status: null });
    expect(read(["evidence_state: cross-verified", "status: draft"]).record).toMatchObject({
      tier: "observed",
      status: "draft",
    });
    expect(read(["status: derived"])).toEqual({
      record: expect.objectContaining({ tier: "observed", status: null }),
      problems: ["OBS-001 has an unknown status: derived"],
    });
  });

  it("report reasoning filed as an observation, and never read it as observed", () => {
    expect(read(["tier: hypothesis"])).toEqual({
      record: undefined,
      problems: ["OBS-001 states a hypothesis tier; an observation is always observed"],
    });
    expect(read(["evidence_state: derived", "status: verified"])).toEqual({
      record: undefined,
      problems: ["OBS-001 states a derived tier; an observation is always observed"],
    });
    const listed = extractNote(
      "observations/OBS-001.md",
      observation(["status: verified", 'derived_from: ["OBS-002"]']),
    );
    expect(messages(listed)).toEqual(["OBS-001 lists derived_from; derivation belongs in a claim"]);
    expect(listed.edges.some((edge) => edge.kind === "derived-from")).toBe(false);
  });

  it("keeps confidence words as written, on the record and on its edges", () => {
    const out = extractNote(
      "observations/OBS-001.md",
      observation(["status: verified", "confidence: medium", "supports:", '  - "[[HYP-001]]"']),
    );
    valid(out);
    expect(out.nodes.find((node) => node.kind === "observation")).toMatchObject({
      confidence: "medium",
    });
    expect(ofKind(out.edges, "supports")).toEqual([
      expect.objectContaining({
        to: "unresolved:HYP-001",
        confidence: "medium",
        source: { file: "observations/OBS-001.md", line: 7, column: 5 },
      }),
    ]);

    const vague = extractNote(
      "observations/OBS-001.md",
      observation(["status: verified", "confidence: very high"]),
    );
    expect(messages(vague)).toEqual([
      "OBS-001 has a confidence that is not 0 to 1, high, medium or low",
    ]);
    expect(vague.nodes.find((node) => node.kind === "observation")).toMatchObject({
      confidence: null,
    });
  });

  it("reads links in any other field as wikilinks, and keeps its plain text for mentions", () => {
    const out = extractNote(
      "observations/OBS-001.md",
      observation([
        "status: verified",
        "related_wallets:",
        '  - "[[WAL-009]]"',
        "  - Farm B",
        'evidence_basis: "Helius getTransaction"',
      ]),
    );
    valid(out);
    expect(
      ofKind(out.edges, "wikilink")
        .filter((edge) => edge.to.startsWith("unresolved:"))
        .map((edge) => [edge.to, edge.source.line, edge.source.column]),
    ).toEqual([["unresolved:WAL-009", 6, 5]]);
    expect(out.text).toEqual(
      expect.arrayContaining([
        { line: 7, column: 5, text: "Farm B" },
        { line: 8, column: 17, text: "Helius getTransaction" },
      ]),
    );
  });

  it("uses the replay's hypothesis statuses: open, weakened and closed", () => {
    const hypothesis = (status: string) =>
      extractNote(
        "hypotheses/HYP-001.md",
        [
          "---",
          "type: hypothesis",
          "id: HYP-001",
          `status: ${status}`,
          "confidence: low",
          "---",
        ].join("\n"),
      );
    expect(hypothesis("weakened").nodes.find((node) => node.kind === "hypothesis")).toMatchObject({
      status: "weakened",
      confidence: "low",
    });
    expect(messages(hypothesis("supported"))).toEqual(["HYP-001 has an unknown status: supported"]);
    const record = { id: "HYP-001", text: "One desk", supports: [], contradicts: [] };
    expect(Hypothesis.safeParse({ ...record, status: "closed", confidence: "low" }).success).toBe(
      true,
    );
    expect(Hypothesis.safeParse({ ...record, status: "supported", confidence: 0.5 }).success).toBe(
      false,
    );
  });
});

describe("transaction notes", () => {
  const transaction = (fields: string[], signature = sigA) =>
    [
      "---",
      "type: transaction",
      "id: TX-001",
      `signature: ${signature}`,
      "timestamp: 2026-08-24T21:36:46Z",
      ...fields,
      "evidence_state: cross-verified",
      "---",
      "# TX-001",
    ].join("\n");

  it("are a tx with its transfer in exact lamports, its fee payer and each signer", () => {
    const out = extractNote(
      "entities/transactions/TX-001.md",
      transaction([
        'from_wallet: "[[WAL-010]]"',
        "to_wallet:",
        '  - "[[WAL-009]]"',
        "asset: SOL",
        "amount: 0.918524820",
        'fee_payer: "[[WAL-010]]"',
        "signers:",
        '  - "[[WAL-010]]"',
        `  - "${payer}"`,
      ]),
    );
    valid(out);
    expect(out.problems).toEqual([]);
    expect(out.nodes.find((node) => node.kind === "tx")).toMatchObject({
      id: nodeId.tx("solana", sigA),
      label: "TX-001",
    });
    expect(ofKind(out.edges, "funds")).toEqual([
      expect.objectContaining({
        from: "unresolved:WAL-010",
        to: "unresolved:WAL-009",
        amount: { chain: "solana", asset: "SOL", units: 918_524_820n, decimals: 9 },
        tx: sigA,
        tier: "observed",
        firstSeen: "2026-08-24T21:36:46Z",
      }),
    ]);
    const tx = nodeId.tx("solana", sigA);
    // Roles run from the wallet to the transaction, the sender's included.
    expect(ofKind(out.edges, "pays-fee-for").map((edge) => [edge.from, edge.to])).toEqual([
      ["unresolved:WAL-010", tx],
    ]);
    expect(ofKind(out.edges, "signs").map((edge) => [edge.from, edge.to])).toEqual([
      ["unresolved:WAL-010", tx],
      [nodeId.wallet("solana", payer), tx],
    ]);
  });

  it("prefer verified lamports, and report what they can't read exactly", () => {
    const read = (fields: string[], signature?: string) =>
      extractNote(
        "entities/transactions/TX-001.md",
        transaction(['from_wallet: "[[WAL-010]]"', ...fields], signature),
      );
    const verified = read([
      'to_wallet: "[[WAL-009]]"',
      "amount_observed: 0.091825",
      "amount_lamports_verified: 91825482",
      "amount_sol_verified: 0.091825482",
    ]);
    expect(ofKind(verified.edges, "funds")[0]?.amount.units).toBe(91_825_482n);
    expect(messages(read(['to_wallet: "[[WAL-009]]"', "amount_observed: 0.091825"]))).toEqual([
      "transaction note gives only a rounded amount",
    ]);
    expect(
      messages(read(["to_wallet:", `  - "${hub}"`, `  - "${relay}"`, "amount_total: 1.5"])),
    ).toEqual(["transaction note sends to several wallets; its transfers come from tables"]);
    expect(messages(read(['to_wallet: "[[WAL-009]]"', "asset: USDC", "amount: 12.5"]))).toEqual([
      "transaction amount is in a token whose decimals are unknown",
    ]);
    expect(messages(read(["to_wallet:", "asset: SOL", "amount: 1"]))).toEqual([
      "transaction note names no sender or no receiver",
    ]);
    expect(messages(read(['to_wallet: "[[WAL-009]]"', "amount: 1"], "not-a-signature"))).toEqual([
      "transaction note has no Solana signature",
    ]);
  });
});

describe("real transfer tables", () => {
  it("read from_address and to_address with lamports, and skip failed transactions", () => {
    const table = [
      "signature,slot,block_time,transfer_index,from_address,to_address,lamports,sol,fee_payer,fee_lamports,err,source",
      `${sigA},441484126,1787607406,1,${hub},${relay},918524820,0.918524820,${payer},5000,,helius_getTransaction`,
      `${sigB},441484127,1787607407,1,${relay},${hub},5,0.000000005,${relay},5000,"{'InstructionError': [2, {'Custom': 2006}]}",helius_getTransaction`,
    ].join("\n");
    expect(isTransferTable(table.slice(0, table.indexOf("\n")))).toBe(true);
    const out = extractTransfers("data/derived/kylie_transfers.csv", table);
    valid(out);
    expect(ofKind(out.edges, "funds")).toEqual([
      expect.objectContaining({
        from: nodeId.wallet("solana", hub),
        to: nodeId.wallet("solana", relay),
        amount: { chain: "solana", asset: "SOL", units: 918_524_820n, decimals: 9 },
        firstSeen: new Date(1_787_607_406_000).toISOString(),
      }),
    ]);
    expect(ofKind(out.edges, "pays-fee-for").map((edge) => [edge.from, edge.to])).toEqual([
      [nodeId.wallet("solana", payer), nodeId.tx("solana", sigA)],
    ]);
    expect(out.problems).toEqual([
      {
        source: { file: "data/derived/kylie_transfers.csv", line: 3, column: 266 },
        message: "failed transaction: no funds moved",
      },
    ]);
  });

  it("read source, target and sol with a row kind, and name every row they skip", () => {
    const table = [
      "source,target,kind,sol,date_wat,evidence",
      `${hub},${relay},transfer,20.0,2025-08-13,funder_map/prior`,
      `${relay},${payer},wsol_close,2.202,2025-08-13,funder_map`,
      `${payer},${hub},cosign,,2025-08-13,desk_session`,
      `${hub},${relay},buy_1slot_after_create,0.5,2025-08-13,f3_snipes`,
      `${hub},${payer},transfer,,2025-09-06,prior`,
    ].join("\n");
    const out = extractTransfers("data/derived/cluster_edges.csv", table);
    valid(out);
    expect(
      ofKind(out.edges, "funds").map((edge) => [edge.amount.units, edge.tx, edge.firstSeen]),
    ).toEqual([
      [20_000_000_000n, null, "2025-08-13T00:00:00+01:00"],
      [2_202_000_000n, null, "2025-08-13T00:00:00+01:00"],
    ]);
    expect(ofKind(out.edges, "cosigns").map((edge) => [edge.from, edge.to, edge.tx])).toEqual([
      [nodeId.wallet("solana", payer), nodeId.wallet("solana", hub), null],
    ]);
    expect(out.problems.map((problem) => [problem.source.line, problem.message])).toEqual([
      [5, "row kind not read: buy_1slot_after_create"],
      [6, "transfer amount is not stated"],
    ]);
  });

  it("read wallet-history exports in SOL, and name token rows without their decimals", () => {
    const table = [
      "Date/Time,Signature,Type,Token,Token Address,Amount,Post Balance,From,To",
      `2026-08-24T21:36:46.000Z,${sigA},Generic,SOL,${wrappedSol},-0.045920991,0.045920991,${hub},${relay}`,
      `2026-08-24T21:40:00.000Z,${sigB},Generic,Token,${payer},12.5,12.5,${hub},${relay}`,
    ].join("\n");
    const out = extractTransfers("data/raw/orb/hub.csv", table);
    valid(out);
    expect(ofKind(out.edges, "funds")).toEqual([
      expect.objectContaining({
        amount: { chain: "solana", asset: "SOL", units: 45_920_991n, decimals: 9 },
        tx: sigA,
        firstSeen: "2026-08-24T21:36:46.000Z",
      }),
    ]);
    expect(out.problems.map((problem) => problem.message)).toEqual([
      "token transfer: the token's decimals are unknown",
    ]);
  });

  it("leave tables without a sender, a receiver and an amount alone", () => {
    expect(isTransferTable("id,public_label,address")).toBe(false);
    expect(isTransferTable("id,address,observed_role,upstream_address,downstream_address")).toBe(
      false,
    );
    expect(isTransferTable("layer,ring_index,address,outbound_edges,outbound_lamports_total")).toBe(
      false,
    );
  });
});

describe("the index over real conventions", () => {
  const wallet = (id: string, address: string, label?: string) => ({
    path: `entities/wallets/${id}.md`,
    content: [
      "---",
      "type: wallet",
      `id: ${id}`,
      `address: ${address}`,
      ...(label ? [`public_label: ${label}`] : []),
      "evidence_state: observed",
      "---",
      `# ${id}`,
    ].join("\n"),
  });

  it("runs a transaction note's transfer between wallets, and reads one transfer once", () => {
    const transfer = `${sigA},441484126,1787607406,1,${hub},${relay},918524820`;
    const repeated = `${sigB},441484127,1787607407,1,${relay},${hub},5`;
    const header = "signature,slot,block_time,transfer_index,from_address,to_address,lamports";
    const exportHeader = "Date/Time,Signature,Type,Token,Token Address,Amount,Post Balance,From,To";
    const exportRow = `2026-08-24T21:36:46.000Z,${sigA},Generic,SOL,${wrappedSol},0.918524820,1,${hub},${relay}`;
    const index = buildIndex([
      wallet("WAL-010", hub),
      wallet("WAL-009", relay),
      {
        path: "entities/transactions/TX-001.md",
        content: [
          "---",
          "type: transaction",
          "id: TX-001",
          `signature: ${sigA}`,
          'from_wallet: "[[WAL-010]]"',
          'to_wallet: "[[WAL-009]]"',
          "amount: 0.918524820",
          "---",
        ].join("\n"),
      },
      {
        path: "data/derived/transfers.csv",
        content: [header, transfer, repeated, repeated].join("\n"),
      },
      { path: "data/raw/orb/hub.csv", content: [exportHeader, exportRow].join("\n") },
      { path: "data/raw/orb/relay.csv", content: [exportHeader, exportRow].join("\n") },
    ]);
    const funds = [...(index.edgesByKind.get("funds") ?? [])].map(
      (id) => index.graph.getEdgeAttributes(id) as Extract<GraphEdge, { kind: "funds" }>,
    );
    expect(funds.map((edge) => [edge.tx, edge.from, edge.to, edge.source.file])).toEqual([
      [
        sigA,
        nodeId.wallet("solana", hub),
        nodeId.wallet("solana", relay),
        "entities/transactions/TX-001.md",
      ],
      [
        sigB,
        nodeId.wallet("solana", relay),
        nodeId.wallet("solana", hub),
        "data/derived/transfers.csv",
      ],
      [
        sigB,
        nodeId.wallet("solana", relay),
        nodeId.wallet("solana", hub),
        "data/derived/transfers.csv",
      ],
    ]);
  });

  it("finds mentions of ids, labels, addresses and titles, once per note, never of one plain word", () => {
    const index = buildIndex([
      wallet("WAL-001", hub, "Farm B"),
      wallet("WAL-002", relay),
      wallet("WAL-003", payer, "Desk 2"),
      {
        path: "entities/wallets/WAL-004.md",
        content: "---\nid: WAL-004\npublic_label: Desk 2\n---\n",
      },
      {
        path: "observations/OBS-001.md",
        content: [
          "---",
          "type: observation",
          "id: OBS-001",
          "status: verified",
          "---",
          "# OBS-001",
          "Farm B funded `[[WAL-002]]` twice; Farm B again, through Desk 2.",
          `See OBS-002, the Timeline and ${payer}.`,
          "```",
          "OBS-003 in a script",
          "```",
        ].join("\n"),
      },
      {
        path: "observations/OBS-002.md",
        content: "---\ntype: observation\nid: OBS-002\nstatus: derived\n---\n",
      },
      {
        path: "observations/OBS-003.md",
        content: "---\ntype: observation\nid: OBS-003\nstatus: verified\n---\n",
      },
      { path: "notes/timeline.md", content: "# Timeline\n" },
      { path: "notes/linked.md", content: "# Linked\n\n[[WAL-001]] is Farm B.\n" },
    ]);
    const mentions = [...(index.edgesByKind.get("mentions") ?? [])].map((id) =>
      index.graph.getEdgeAttributes(id),
    );
    expect(
      mentions.map((edge) => [edge.from, edge.to, edge.source.line, edge.source.column]),
    ).toEqual([
      ["note:observations/OBS-001.md", "note:entities/wallets/WAL-001.md", 7, 1],
      ["note:observations/OBS-001.md", "note:entities/wallets/WAL-002.md", 7, 18],
      ["note:observations/OBS-001.md", "observation:OBS-002", 8, 5],
      ["note:observations/OBS-001.md", nodeId.wallet("solana", payer), 8, 31],
    ]);
    expect(mentions.every((edge) => edge.tier === "observed" && edge.confidence === 1)).toBe(true);
    expect(index.files.get("observations/OBS-001.md")?.edges).toEqual(
      expect.arrayContaining(mentions.map((edge) => edge.id)),
    );
  });

  it("keeps written links out of the mention text, and inline code in it", () => {
    expect(mentionLines("See [[WAL-001]] and `[[TX-002]]`.\n```\nOBS-003\n```\nend", 4)).toEqual([
      { line: 4, text: "See             and `[[TX-002]]`." },
      { line: 8, text: "end" },
    ]);
  });
});
