import { AgentRun, SolanaAddress, SolanaSignature, sha256Hex } from "@burn/case-model";
import { beforeAll, describe, expect, it } from "vitest";
import { type GeneratedFile, generateLaunchDesk, LAUNCH_DESK } from "../scripts/generate";

const encode = (text: string) =>
  new (
    globalThis as unknown as { TextEncoder: new () => { encode(t: string): Uint8Array } }
  ).TextEncoder().encode(text);

let files: GeneratedFile[];
let byPath: Map<string, string>;
const file = (path: string) => {
  const content = byPath.get(path);
  if (content === undefined) throw new Error(`${path} wasn't generated`);
  return content;
};
const rows = (path: string) =>
  file(path)
    .trimEnd()
    .split("\n")
    .slice(1)
    .map((line) => line.split(","));

beforeAll(async () => {
  files = await generateLaunchDesk(1);
  byPath = new Map(files.map((item) => [item.path, item.content]));
}, 60_000);

describe("determinism", () => {
  it("gives the same bytes for the same seed", async () => {
    const again = await generateLaunchDesk(1);
    expect(again.map((item) => item.path)).toEqual(files.map((item) => item.path));
    for (const [index, item] of again.entries()) {
      expect(item.content === files[index]?.content, item.path).toBe(true);
    }
  }, 60_000);

  it("gives a different case for a different seed", async () => {
    const other = await generateLaunchDesk(2);
    expect(other.find((item) => item.path === "data/derived/entity_index.csv")?.content).not.toBe(
      file("data/derived/entity_index.csv"),
    );
  }, 60_000);

  it("lists paths in byte order, each once", () => {
    const paths = files.map((item) => item.path);
    expect(paths).toEqual([...new Set(paths)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
  });
});

describe("shape (08-guardrails)", () => {
  it("has 76 desk wallets, 350 loaders and 1,400 co-signed wallets, each with a full address", () => {
    const index = rows("data/derived/entity_index.csv");
    const count = (group: string) => index.filter((row) => row[3] === group).length;
    expect([count("desk"), count("loader"), count("cosigned")]).toEqual([
      LAUNCH_DESK.deskWallets,
      LAUNCH_DESK.loaders,
      LAUNCH_DESK.cosignedWallets,
    ]);
    const addresses = index.map((row) => row[2] ?? "");
    expect(new Set(addresses).size).toBe(addresses.length);
    for (const address of addresses) {
      expect(address).toHaveLength(44);
      expect(SolanaAddress.safeParse(address).success, address).toBe(true);
    }
    expect(files.filter((item) => item.path.startsWith("entities/wallets/"))).toHaveLength(76);
    expect(files.filter((item) => item.path.startsWith("entities/intermediaries/"))).toHaveLength(
      350,
    );
  });

  it("moves amounts from 0.000005 to 7,000 SOL as integer lamports, over five months", () => {
    const legs = rows("data/derived/transfers.csv");
    expect(legs.length).toBeGreaterThan(90_000);
    const amounts = legs.map((row) => BigInt(row[6] ?? "x"));
    // biome-ignore lint/complexity/useMathMinMax: Math.min doesn't take bigint.
    const min = amounts.reduce((a, b) => (b < a ? b : a));
    // biome-ignore lint/complexity/useMathMinMax: Math.max doesn't take bigint.
    const max = amounts.reduce((a, b) => (b > a ? b : a));
    expect(min).toBeGreaterThanOrEqual(LAUNCH_DESK.minLamports);
    expect(min).toBeLessThan(10_000n);
    expect(max).toBeLessThanOrEqual(LAUNCH_DESK.maxLamports);
    expect(max).toBeGreaterThan(3_000_000_000_000n);
    const times = legs.map((row) => Date.parse(row[2] ?? ""));
    const days = (Math.max(...times) - Math.min(...times)) / 86_400_000;
    expect(days).toBeGreaterThan(140);
    expect(days).toBeLessThanOrEqual(153);
  });

  it("has about 22,000 signed transactions, many paid for by another wallet", () => {
    const legs = rows("data/derived/transfers.csv");
    const signatures = new Set(legs.map((row) => row[0] ?? ""));
    expect(signatures.size).toBe(LAUNCH_DESK.transactions);
    for (const signature of [...signatures].slice(0, 500)) {
      expect(SolanaSignature.safeParse(signature).success, signature).toBe(true);
    }
    const cosignedShare = legs.filter((row) => row[7] !== row[3]).length / legs.length;
    expect(cosignedShare).toBeGreaterThan(0.1);
  });

  it("has missing receipts, contradicting observations and duplicate funders", () => {
    const signatures = new Set(rows("data/derived/transfers.csv").map((row) => row[0]));
    const cited = files
      .filter((item) => item.path.startsWith("observations/"))
      .flatMap((item) =>
        [...item.content.matchAll(/\[\[([1-9A-HJ-NP-Za-km-z]{80,90})\]\]/g)].map((m) => m[1]),
      );
    expect(cited.length).toBeGreaterThan(40);
    expect(cited.some((signature) => !signatures.has(signature))).toBe(true);
    expect(cited.some((signature) => signatures.has(signature))).toBe(true);

    const contradicting = files.filter((item) =>
      /^contradicts: \["OBS-\d{3}"\]$/m.test(item.content),
    );
    expect(contradicting.length).toBeGreaterThanOrEqual(3);

    const funders = JSON.parse(file("data/derived/funder_map.json")) as Record<string, unknown[]>;
    expect(Object.values(funders).filter((list) => list.length > 1).length).toBeGreaterThanOrEqual(
      30,
    );
  });

  it("writes claim blocks the way ADR-020 describes them", () => {
    const note = file("observations/OBS-001.md");
    expect(note).toMatch(/^> \[!claim (observed|derived|hypothesis) 0\.\d\d\] .+$/m);
    expect(note).toMatch(/^> \^clm-001$/m);
    expect(note).toMatch(/\[\[(WAL|INT)-\d{3}\]\]/);
  });

  it("has about 2,000 agent runs, each a valid AgentRun line", () => {
    const lines = file("agent-runs.jsonl").trimEnd().split("\n");
    expect(lines).toHaveLength(LAUNCH_DESK.agentRuns);
    for (const line of lines) expect(AgentRun.safeParse(JSON.parse(line)).success, line).toBe(true);
  });

  it("groups the calls into runs, with every result and no call id twice", () => {
    const calls = file("agent-runs.jsonl")
      .trimEnd()
      .split("\n")
      .map((line) => AgentRun.parse(JSON.parse(line)));
    expect(new Set(calls.map((call) => call.id)).size).toBe(calls.length);
    const runs = new Set(calls.map((call) => call.run)).size;
    expect(runs).toBeGreaterThan(25);
    expect(runs).toBeLessThan(80);
    expect([...new Set(calls.map((call) => call.result))].sort()).toEqual([
      "cached",
      "error",
      "ok",
      "refused",
      "timeout",
    ]);
    for (const call of calls) {
      if (call.result !== "ok") expect(call.cost.credits).toBe(0);
      for (const id of call.producedIds) expect(id).toMatch(/^PRP-/);
      if (call.producedIds.length > 0) expect(call.tool).toBe("propose_finding");
    }
  });

  it("writes the conventions real vaults use beside Burn's own (ADR-031)", () => {
    const notes = files.filter((item) => item.path.startsWith("entities/transactions/"));
    expect(notes).toHaveLength(12);
    for (const note of notes) {
      expect(note.content).toMatch(/^type: transaction$/m);
      expect(note.content).toMatch(/^to_wallet:\n {2}- "/m);
      expect(note.content).toMatch(/^(amount|amount_lamports_verified): \d/m);
      expect(note.content).toMatch(/^evidence_state: cross-verified$/m);
    }
    const observations = files.filter((item) => item.path.startsWith("observations/"));
    const real = observations.filter((item) => !/^tier:/m.test(item.content));
    expect(real.length).toBeGreaterThan(5);
    for (const note of real) {
      expect(note.content).toMatch(/^status: (verified|cross-verified)$/m);
      expect(note.content).toMatch(/^confidence: (high|medium|low)$/m);
      expect(note.content).toMatch(/^related_wallets:\n {2}- "\[\[/m);
    }
    expect(observations.length - real.length).toBeGreaterThan(5);
    // An observation is always observed; derived and hypothesis reasoning lives in its claim.
    for (const note of observations) {
      expect(note.content).not.toMatch(/^tier: (derived|hypothesis)$/m);
      expect(note.content).not.toMatch(/^derived_from:/m);
    }
    expect(observations.some((item) => /^status: draft$/m.test(item.content))).toBe(true);
    for (const id of ["HYP-001", "HYP-002", "HYP-003"])
      expect(file(`hypotheses/${id}.md`)).toMatch(/^status: (open|weakened|closed)$/m);
    expect(file("data/raw/orb/WAL-001.csv").split("\n")[0]).toBe(
      "Date/Time,Signature,Type,Token,Token Address,Amount,Post Balance,From,To",
    );
  });

  it("pins every data file in the manifest", async () => {
    const manifest = file("data/raw/MANIFEST.sha256").trimEnd().split("\n");
    const derived = files.filter(
      (item) => item.path.startsWith("data/") && item.path !== "data/raw/MANIFEST.sha256",
    );
    expect(manifest).toHaveLength(derived.length);
    for (const item of derived) {
      expect(manifest).toContain(`${await sha256Hex(encode(item.content))}  ${item.path}`);
    }
  });
});
