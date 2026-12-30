import Ajv2020 from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import {
  AgentRun,
  AmountRecord,
  CoverageRecord,
  Entity,
  Hypothesis,
  InputManifest,
  PreparedCaseV2Evidence,
  PreparedCaseV2Manifest,
  Proposal,
  ProposalReview,
  Receipt,
  RecordReference,
  WindowBlock,
  WindowSummary,
} from "../src";

// The case folder's JSON file formats (ADR-020, ADR-021), one `$defs` entry each. Notes are
// Markdown, not JSON, so they aren't here; their frontmatter is free-form.
const formats = {
  "case.json": PreparedCaseV2Manifest,
  "evidence.json": PreparedCaseV2Evidence,
  "agent-runs.jsonl line": AgentRun,
  proposal: Proposal,
  "proposal review": ProposalReview,
  entity: Entity,
  hypothesis: Hypothesis,
  amount: AmountRecord,
  receipt: Receipt,
  "record reference": RecordReference,
  "input manifest": InputManifest,
  "coverage record": CoverageRecord,
  "window summary": WindowSummary,
  "window block": WindowBlock,
} as const;
type Format = keyof typeof formats;

/** Rules JSON Schema can't express (ADR-029). zod enforces them; the Rust core must test them too. */
const ZOD_ONLY = [
  "a base58 key or signature decodes to exactly 32 or 64 bytes",
  "record ids and claim ids are unique within evidence.json",
  "lastSeen is not before firstSeen, and end is not before start",
  "an agent call that failed, timed out or was refused has a reason",
  "an input manifest's paths don't collide, even differing only in case",
];

/**
 * Rules about files, which neither zod nor JSON Schema can see (ADR-042). The Rust core checks
 * them when it reads a receipt back, and rust-case-folder.test.ts checks the writer's folder.
 */
const FILE_RULES = [
  "a receipt's digest, requestKey and rawDigest match its files",
  "a receipt file is named by its digest",
  "a window block's table matches its SHA-256, and window.json follows from the blocks beside it",
];

function caseFormatSchema() {
  const defs: Record<string, unknown> = {};
  for (const [name, schema] of Object.entries(formats)) {
    const { $schema: _, ...def } = schema.toJSONSchema({
      target: "draft-2020-12",
      io: "input",
      unrepresentable: "throw",
    }) as Record<string, unknown>;
    defs[name] = def;
  }
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "urn:burn:case-format",
    title: "Burn case folder: JSON file formats",
    description: `Generated from the zod schemas in @burn/case-model (ADR-029). Amounts are decimal strings of base units. Rules only zod enforces: ${ZOD_ONLY.join("; ")}. Rules about files: ${FILE_RULES.join("; ")}.`,
    $defs: defs,
  };
}

const schema = caseFormatSchema();
const ajv = new Ajv2020({ strict: true, allErrors: true, validateFormats: false });
ajv.addSchema(schema);
const validators = Object.fromEntries(
  Object.keys(formats).map((name) => [
    name,
    ajv.compile({ $ref: `urn:burn:case-format#/$defs/${encodeURIComponent(name)}` }),
  ]),
) as Record<Format, ReturnType<typeof ajv.compile>>;

const agree = (format: Format, value: unknown) => ({
  zod: formats[format].safeParse(value).success,
  json: validators[format](value) === true,
});

// Fixture documents and real-shape samples.
const fs = (
  globalThis as unknown as {
    process: {
      getBuiltinModule(id: "node:fs"): {
        readFileSync(path: object, encoding: "utf8"): string;
        readdirSync(path: object): string[];
      };
    };
  }
).process.getBuiltinModule("node:fs");
const here = (import.meta as unknown as { url: string }).url;
const URLCtor = (globalThis as unknown as { URL: new (path: string, base: string) => object }).URL;
const fixtureJson = (path: string) =>
  JSON.parse(fs.readFileSync(new URLCtor(`./fixtures/prepared-case-v2/${path}`, here), "utf8"));

// The receipts the Rust writer produced from recorded mainnet reads (BW-05-06).
const writerReceipts = new URLCtor("../../../crates/burn-core/tests/case-folder/receipts/", here);
const receiptSamples = fs
  .readdirSync(writerReceipts)
  .filter((name) => /^[0-9a-f]{64}\.json$/.test(name))
  .sort()
  .map((name) => JSON.parse(fs.readFileSync(new URLCtor(name, `${writerReceipts}`), "utf8")));

// The window the Rust writer produced (BW-05-16).
const writerWindow = new URLCtor(
  "../../../crates/burn-core/tests/window-folder/windows/mainnet-beta-483134774-483134782/",
  here,
);
const windowFile = (name: string) =>
  JSON.parse(fs.readFileSync(new URLCtor(name, `${writerWindow}`), "utf8"));

const wallet = "EiSzonxXNpK622F4pKiWUjuUk3upJ8LsFYyydUqA5VQJ";
const mint = "61A7i2ckXBphMFoadE6AsdkTP4WaZEtotnjsUgSBY3An";
const tx =
  "Y9b2JhE6JpEQqCBJMCfp2jqpQz8vRq8V1zSoqXUDAGxCaQac68D298WNLdsB1VibQoRHqx1ddDqWvPkcDCdoKgb";
const samples: Record<Format, unknown[]> = {
  "case.json": [fixtureJson("synthetic-launch/case.json")],
  "evidence.json": [fixtureJson("synthetic-launch/evidence.json")],
  "agent-runs.jsonl line": [
    {
      id: "call-0001",
      run: "run-001",
      tool: "analyse_funders",
      start: "2026-11-01T00:06:46Z",
      end: "2026-11-01T01:06:57.250+01:00",
      cost: { credits: 30.25, usd: 0.0125 },
      result: "ok",
      receipts: [`sha256:${"0f".repeat(32)}`],
      producedIds: ["PRP-a-001"],
      request: `{"address":"${wallet}"}`,
      response: '{"hops":[]}',
    },
  ],
  proposal: [
    {
      version: 1,
      id: "PRP-20261227T120411120-3fa1-001",
      run: "run-20261227T120411120-3fa1",
      tier: "derived",
      statement: "One wallet paid both creators.",
      confidence: 0.6,
      subjects: [wallet],
      receipts: [`sha256:${"0f".repeat(32)}`],
      createdAt: "2026-12-27T12:04:11.120Z",
    },
  ],
  "proposal review": [
    {
      version: 1,
      proposal: "PRP-20261227T120411120-3fa1-001",
      run: "run-20261227T120411120-3fa1",
      decision: "accepted",
      at: "2026-12-27T12:10:00Z",
      reason: "Checked both transactions.",
      record: "findings/PRP-20261227T120411120-3fa1-001.md",
    },
  ],
  entity: [
    {
      id: "E-1",
      chain: "solana",
      kind: "wallet",
      address: wallet,
      label: "Deployer",
      firstSeen: "2026-11-02T08:14:05Z",
    },
    { id: "E-2", chain: "solana", kind: "tx", address: tx },
    { id: "E-3", chain: "solana", kind: "token", address: mint },
    { id: "E-4", chain: "base", kind: "wallet", address: `0x${"aB".repeat(20)}` },
    { id: "E-5", chain: "ethereum", kind: "tx", address: `0x${"0c".repeat(32)}` },
  ],
  hypothesis: [
    {
      id: "H-1",
      text: "One operator",
      status: "open",
      confidence: 0.35,
      supports: ["OBS-001"],
      contradicts: [],
    },
  ],
  amount: [
    { chain: "solana", asset: "SOL", units: "18446744073709551615" },
    { chain: "solana", asset: mint, units: "0" },
    { chain: "ethereum", asset: "ETH", units: "38191939298334930500000" },
    { chain: "base", asset: `0x${"ab".repeat(20)}`, units: "1" },
    { chain: "optimism", asset: "USDC", units: "1" },
  ],
  receipt: receiptSamples,
  "record reference": [
    { namespace: "SYN-LAUNCH-001", kind: "record", id: "OBS-001" },
    {
      namespace: "SYN-LAUNCH-001",
      kind: "block",
      id: "clm-003",
      digest: `sha256:${"ab".repeat(32)}`,
    },
  ],
  "input manifest": [
    {
      version: 1,
      namespace: "SYN-LAUNCH-001",
      network: "mainnet-beta",
      files: [
        { path: "00_CASE.md", bytes: 412, sha256: `sha256:${"0f".repeat(32)}` },
        { path: "receipts/a.response.json", bytes: 0, sha256: `sha256:${"e3".repeat(32)}` },
      ],
    },
  ],
  "window summary": [
    windowFile("window.json"),
    { ...windowFile("window.json"), closedBy: null, settled: [] },
  ],
  "window block": ["774", "776", "777", "779"].map((slot) =>
    windowFile(`blocks/483134${slot}.json`),
  ),
  "coverage record": [
    {
      version: 1,
      method: "getSignaturesForAddress",
      network: "mainnet-beta",
      provider: "public-rpc",
      scope: { accounts: [wallet], tokenAccounts: "excluded" },
      interval: { unit: "time", from: "2026-07-01T00:00:00Z", to: "2026-07-03T00:00:00Z" },
      commitment: "finalized",
      pagination: "stopped",
      stopReason: "pruned",
      decoder: { name: "burn-chain-solana", version: "0.0.0" },
      skipped: [{ reason: "failed transaction", count: 2 }],
      receipts: [`sha256:${"0f".repeat(32)}`],
      capturedAt: "2026-07-03T00:00:05Z",
      slotWatermark: "483135594",
    },
    {
      version: 1,
      method: "wallet-history export",
      network: "unknown",
      provider: "explorer",
      scope: { accounts: [wallet], tokenAccounts: "unknown" },
      interval: { unit: "slot", from: "483000000", to: "483135594" },
      commitment: "unknown",
      pagination: "unknown",
      skipped: [],
      receipts: [],
    },
  ],
};

/** Breaks a document one field at a time: every break should be refused by both sides. */
function* broken(value: unknown): Generator<[string, unknown]> {
  if (Array.isArray(value)) {
    for (const [index, item] of value.slice(0, 2).entries()) {
      for (const [how, changed] of broken(item)) {
        yield [`[${index}]${how}`, value.map((other, at) => (at === index ? changed : other))];
      }
    }
    return;
  }
  if (typeof value !== "object" || value === null) return;
  const record = value as Record<string, unknown>;
  yield ["+unexpected", { ...record, unexpected: "field" }];
  for (const [key, field] of Object.entries(record)) {
    const without = { ...record };
    delete without[key];
    yield [`-${key}`, without];
    yield [`.${key}=null`, { ...record, [key]: null }];
    yield [`.${key}={}`, { ...record, [key]: {} }];
    if (typeof field === "string") {
      yield [`.${key}=" "`, { ...record, [key]: " " }];
      yield [`.${key}=O0Il`, { ...record, [key]: `${field}O0Il/../` }];
    }
    if (typeof field === "number") yield [`.${key}=-1`, { ...record, [key]: -1 }];
    for (const [how, changed] of broken(field))
      yield [`.${key}${how}`, { ...record, [key]: changed }];
  }
}

describe("the case-format JSON Schema", () => {
  it("is generated from zod and checked in", async () => {
    await expect(`${JSON.stringify(schema, null, 2)}\n`).toMatchFileSnapshot(
      "../schema/case-format.schema.json",
    );
  });

  it("validates every fixture and sample, as zod does", () => {
    for (const [format, documents] of Object.entries(samples) as [Format, unknown[]][]) {
      for (const document of documents) {
        expect(agree(format, document), format).toEqual({ zod: true, json: true });
      }
    }
  });

  it("agrees with zod on every generated break, in both directions", () => {
    let checked = 0;
    for (const [format, documents] of Object.entries(samples) as [Format, unknown[]][]) {
      for (const document of documents) {
        for (const [how, changed] of broken(document)) {
          const result = agree(format, changed);
          // A break may still be valid (an optional field removed); both sides must say the same.
          expect(
            result.json,
            `${format} ${how}: zod ${result.zod}, JSON Schema ${result.json}`,
          ).toBe(result.zod);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(250);
  });

  it("differs from zod only on the listed zod-only rules", () => {
    const shortKey = "11111111111111111111111111111111111"; // 35 chars, base58, but 33 bytes
    const cases: [Format, unknown][] = [
      ["entity", { id: "E-1", chain: "solana", kind: "wallet", address: shortKey }],
      [
        "evidence.json",
        {
          records: [
            { id: "SRC-1", title: "a", source: "a.md" },
            { id: "SRC-1", title: "b", source: "b.md" },
          ],
          claims: [{ id: "c", statement: "s", scope: "x", level: "observed", citations: [] }],
        },
      ],
      [
        "agent-runs.jsonl line",
        { ...(samples["agent-runs.jsonl line"][0] as object), end: "2026-10-31T00:00:00Z" },
      ],
      [
        "agent-runs.jsonl line",
        { ...(samples["agent-runs.jsonl line"][0] as object), result: "refused" },
      ],
      [
        "input manifest",
        {
          ...(samples["input manifest"][0] as object),
          files: [
            { path: "notes/Lead.md", bytes: 1, sha256: `sha256:${"0f".repeat(32)}` },
            { path: "notes/lead.md", bytes: 1, sha256: `sha256:${"0f".repeat(32)}` },
          ],
        },
      ],
    ];
    for (const [format, value] of cases)
      expect(agree(format, value), format).toEqual({ zod: false, json: true });
    expect(ZOD_ONLY).toHaveLength(cases.length);
  });

  it("names exactly zod's fields: an extra field on either side fails", () => {
    type Def = { properties?: Record<string, unknown>; oneOf?: Def[] };
    const defs = schema.$defs as Record<string, Def>;
    expect(Object.keys(defs["case.json"]?.properties ?? {})).toEqual(
      Object.keys(PreparedCaseV2Manifest.shape),
    );
    expect(Object.keys(defs.hypothesis?.properties ?? {})).toEqual(Object.keys(Hypothesis.shape));
    // One form a kind of chain (ADR-046), with the same fields.
    expect(defs.amount?.oneOf?.map((form) => Object.keys(form.properties ?? {}))).toEqual([
      ["chain", "asset", "units"],
      ["chain", "asset", "units"],
    ]);
  });

  it("round-trips amounts through their decimal-string form", () => {
    const amount = AmountRecord.decode({
      chain: "solana",
      asset: "SOL",
      units: "18446744073709551615",
    });
    expect(amount.units).toBe(18_446_744_073_709_551_615n);
    expect(AmountRecord.encode(amount)).toEqual({
      chain: "solana",
      asset: "SOL",
      units: "18446744073709551615",
    });
    expect(AmountRecord.safeParse({ chain: "solana", asset: "SOL", units: "007" }).success).toBe(
      false,
    );
    expect(AmountRecord.safeParse({ chain: "solana", asset: "SOL", units: 7 }).success).toBe(false);
  });
});
