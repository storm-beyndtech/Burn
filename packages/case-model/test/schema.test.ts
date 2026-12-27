import { describe, expect, it } from "vitest";
import {
  AgentRun,
  Amount,
  base58ByteLength,
  costUnits,
  Entity,
  Hypothesis,
  Note,
  SolanaAddress,
  SolanaSignature,
  tookWords,
} from "../src";

// Synthetic keys and signatures (random bytes, base58), the same ones the fixture case cites.
const deployer = "EiSzonxXNpK622F4pKiWUjuUk3upJ8LsFYyydUqA5VQJ";
const mint = "61A7i2ckXBphMFoadE6AsdkTP4WaZEtotnjsUgSBY3An";
const tx =
  "Y9b2JhE6JpEQqCBJMCfp2jqpQz8vRq8V1zSoqXUDAGxCaQac68D298WNLdsB1VibQoRHqx1ddDqWvPkcDCdoKgb";
// Public program ids: the system program (32 zero bytes), SPL Token, and the wrapped SOL mint.
const systemProgram = "11111111111111111111111111111111";
const tokenProgram = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const wrappedSol = "So11111111111111111111111111111111111111112";

describe("base58", () => {
  it("counts decoded bytes, leading 1s included", () => {
    expect(base58ByteLength(systemProgram)).toBe(32);
    expect(base58ByteLength(tokenProgram)).toBe(32);
    expect(base58ByteLength(wrappedSol)).toBe(32);
    expect(base58ByteLength(tx)).toBe(64);
  });

  it.each(["0", "O", "I", "l", "+", " "])("rejects the character %j", (char) => {
    expect(base58ByteLength(`${deployer.slice(0, 20)}${char}${deployer.slice(21)}`)).toBe(-1);
  });

  it("accepts addresses and signatures only at their own length", () => {
    for (const address of [deployer, mint, systemProgram, tokenProgram, wrappedSol]) {
      expect(SolanaAddress.safeParse(address).success).toBe(true);
    }
    expect(SolanaAddress.safeParse(tx).success).toBe(false);
    expect(SolanaAddress.safeParse(deployer.slice(0, 30)).success).toBe(false);
    expect(SolanaAddress.safeParse(`0x${"ab".repeat(20)}`).success).toBe(false);
    expect(SolanaSignature.safeParse(tx).success).toBe(true);
    expect(SolanaSignature.safeParse(deployer).success).toBe(false);
  });
});

describe("Amount", () => {
  it("holds bigint lamports up to u64 and beyond, never a float", () => {
    const max = { chain: "solana", asset: "SOL", units: 18_446_744_073_709_551_615n };
    expect(Amount.parse(max)).toEqual(max);
    expect(Amount.parse({ chain: "solana", asset: mint, units: 0n }).units).toBe(0n);
    expect(Amount.safeParse({ chain: "solana", asset: "SOL", units: 1 }).success).toBe(false);
    expect(Amount.safeParse({ chain: "solana", asset: "SOL", units: 1.5 }).success).toBe(false);
    expect(Amount.safeParse({ chain: "solana", asset: "SOL", units: -1n }).success).toBe(false);
  });

  it("names its chain and asset", () => {
    expect(Amount.safeParse({ asset: "SOL", units: 1n }).success).toBe(false);
    expect(Amount.safeParse({ chain: "solana", units: 1n }).success).toBe(false);
    expect(Amount.safeParse({ chain: "solana", asset: "USDC", units: 1n }).success).toBe(false);
  });
});

describe("Entity", () => {
  const wallet = {
    id: "E-deployer",
    chain: "solana",
    kind: "wallet",
    address: deployer,
    label: "Deployer",
    firstSeen: "2026-11-02T08:14:05Z",
    lastSeen: "2026-11-03T21:40:00.512+01:00",
  };

  it("round-trips each kind", () => {
    for (const entity of [
      wallet,
      { id: "E-mint", chain: "solana", kind: "token", address: mint },
      { id: "E-token-program", chain: "solana", kind: "program", address: tokenProgram },
      { id: "E-tx", chain: "solana", kind: "tx", address: tx },
    ]) {
      expect(Entity.parse(entity)).toEqual(entity);
    }
  });

  it("checks the address against the kind", () => {
    expect(Entity.safeParse({ ...wallet, kind: "tx" }).success).toBe(false);
    expect(Entity.safeParse({ ...wallet, address: tx }).success).toBe(false);
    expect(Entity.safeParse({ ...wallet, kind: "account" }).success).toBe(false);
  });

  it("refuses a last sighting before the first, and times without a zone", () => {
    expect(Entity.safeParse({ ...wallet, lastSeen: "2026-11-01T00:00:00Z" }).success).toBe(false);
    expect(Entity.safeParse({ ...wallet, firstSeen: "2026-11-02T08:14:05" }).success).toBe(false);
  });

  it("refuses an entity without a chain or with a field ADR-021 doesn't define", () => {
    const { chain: _, ...unchained } = wallet;
    expect(Entity.safeParse(unchained).success).toBe(false);
    expect(Entity.safeParse({ ...wallet, balance: 1n }).success).toBe(false);
  });
});

describe("Hypothesis", () => {
  const hypothesis = {
    id: "H-1",
    text: "The funder and the sink are run by the same operator.",
    status: "open",
    confidence: 0.35,
    supports: ["finding-1"],
    contradicts: [],
  };

  it("round-trips and bounds its confidence", () => {
    expect(Hypothesis.parse(hypothesis)).toEqual(hypothesis);
    expect(Hypothesis.safeParse({ ...hypothesis, confidence: 1.01 }).success).toBe(false);
    expect(Hypothesis.safeParse({ ...hypothesis, confidence: -0.01 }).success).toBe(false);
    expect(Hypothesis.safeParse({ ...hypothesis, status: "confirmed" }).success).toBe(false);
  });
});

describe("Note", () => {
  const note = {
    path: "notes/funding.md",
    title: "Funding",
    body: "# Funding\n\nSee [[deploy]].\n",
    frontmatter: { tags: ["funding"], reviewed: false },
  };

  it("round-trips with its body untouched", () => {
    expect(Note.parse(note)).toEqual(note);
    expect(Note.parse({ ...note, body: "" }).body).toBe("");
  });

  it.each(["../outside.md", "/abs.md", "C:/case/a.md", "notes\\a.md", "notes//a.md", "./a.md", ""])(
    "refuses the path %j",
    (path) => {
      expect(Note.safeParse({ ...note, path }).success).toBe(false);
    },
  );
});

describe("how a call reads", () => {
  it.each([
    [0, 0, 0, 0],
    [12.25, 0, 1225, 2],
    [0.25, 2, 25, 2],
    [0.000125, 2, 125, 6],
    [0.1 + 0.2, 2, 30, 2],
  ])("keeps every decimal of %s, at least %s", (cost, least, value, decimals) => {
    expect(costUnits(cost, least)).toEqual({ value, decimals });
  });

  it.each([
    [0, "under 1 s"],
    [840, "840 ms"],
    [12_400, "12.4 s"],
    [30_000, "30 s"],
    [59_990, "1m 0s"],
    [185_000, "3m 5s"],
    [7_800_000, "2h 10m"],
  ])("says %s ms took %s", (ms, words) => {
    expect(tookWords(ms)).toBe(words);
  });
});

describe("AgentRun", () => {
  const call = {
    id: "call-0001",
    run: "run-001",
    tool: "analyse_funders",
    start: "2026-11-04T10:00:00Z",
    end: "2026-11-04T10:02:31.250Z",
    cost: { credits: 12.5, usd: null },
    result: "ok",
    receipts: [`sha256:${"0f".repeat(32)}`],
    producedIds: ["PRP-a-001"],
    request: `{"address":"${deployer}","hops":2}`,
    response: '{"hops":[]}',
  };

  it("round-trips one jsonl line", () => {
    expect(AgentRun.parse(JSON.parse(JSON.stringify(call)))).toEqual(call);
  });

  it("refuses an end before the start, a negative cost and an unknown result", () => {
    const refused = (change: object) => !AgentRun.safeParse({ ...call, ...change }).success;
    expect(refused({ end: "2026-11-04T09:59:59Z" })).toBe(true);
    expect(refused({ cost: { credits: -1, usd: null } })).toBe(true);
    expect(refused({ cost: { credits: 1, usd: -0.01 } })).toBe(true);
    expect(refused({ result: "cancelled" })).toBe(true);
    expect(refused({ receipts: ["receipts/0f.json"] })).toBe(true);
  });

  it.each(["error", "timeout", "refused"])("needs a reason when the result is %s", (result) => {
    const parsed = AgentRun.safeParse({ ...call, result });
    expect(parsed.error?.issues[0]?.path).toEqual(["reason"]);
    expect(AgentRun.safeParse({ ...call, result, reason: "budget spent" }).success).toBe(true);
  });

  it("needs no reason when a call was answered from the cache", () => {
    expect(AgentRun.safeParse({ ...call, result: "cached" }).success).toBe(true);
  });
});
