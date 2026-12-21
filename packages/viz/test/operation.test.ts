import { buildIndex, type CaseFile, createIncrementalIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { beforeAll, describe, expect, it } from "vitest";
import { type OperationProjection, projectOperation } from "../src/projections/operation";

const A = "7EcDhSYGxXyscszYEp35KHN8vvw3svAuLKTzXwCFLtV";
const B = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const C = "HN7cABqLq46Es1jh92dQQisAq662SmxELLLsHHe4YWrH";
const PAYER = "BPFLoaderUpgradeab1e11111111111111111111111";
const SIG1 =
  "5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW";
const SIG2 =
  "4bJpWJk5aYtQ2rYZ1hXK9pE8G8H6PjM6fXn2v2ZJ2sGdQkR9cYwVb1zQqU5gRk8sT3mN7xL4pW6dJ9hF2aC1eB3D";

const ledger = (rows: string[]) =>
  ["signature,slot,block_time,source,target,kind,lamports,fee_payer", ...rows].join("\n");

const live = (projection: OperationProjection) => ({
  entities: [...projection.entities.values()].sort((a, b) => a.id.localeCompare(b.id)),
  flows: [...projection.flows.values()].sort((a, b) => a.id.localeCompare(b.id)),
  roles: [...projection.roles.values()].sort((a, b) => a.id.localeCompare(b.id)),
  totals: [...projection.totals.values()].sort((a, b) => a.id.localeCompare(b.id)),
});

describe("operation projection on a small case", () => {
  const files: CaseFile[] = [
    {
      path: "data/derived/transfers.csv",
      content: ledger([
        `${SIG1},1,2026-06-01T00:00:00Z,${A},${B},transfer,1500000000,${PAYER}`,
        `${SIG1},1,2026-06-01T00:00:00Z,${A},${C},transfer,250000000,${PAYER}`,
        `${SIG2},2,2026-06-02T00:00:00Z,${A},${B},transfer,5000,`,
        `${SIG2},2,2026-06-02T00:00:00Z,${B},${C},cosign,,`,
      ]),
    },
  ];
  const wallet = (address: string) => `wallet:solana:${address}`;

  it("keeps wallets and transactions as entities and every funds edge as a flow", () => {
    const { current } = projectOperation(buildIndex(files));
    const kinds = [...current.entities.values()].map((entity) => entity.kind);
    expect(kinds.filter((kind) => kind === "wallet")).toHaveLength(4);
    expect(kinds.filter((kind) => kind === "tx")).toHaveLength(2);
    expect(current.flows.size).toBe(3);
    const first = [...current.flows.values()].find((flow) => flow.units === 1_500_000_000n);
    expect(first).toMatchObject({
      from: wallet(A),
      to: wallet(B),
      asset: "SOL",
      decimals: 9,
      tx: `tx:solana:${SIG1}`,
      time: Date.parse("2026-06-01T00:00:00Z"),
    });
  });

  it("sums funds only, per wallet pair and asset, in integer base units", () => {
    const { current } = projectOperation(buildIndex(files));
    const ab = current.totals.get(`${wallet(A)}->${wallet(B)}:SOL`);
    expect(ab).toMatchObject({ units: 1_500_005_000n, flows: 2 });
    expect(current.totals.get(`${wallet(A)}->${wallet(C)}:SOL`)?.units).toBe(250_000_000n);
    // The co-sign row and the fee payer move nothing.
    expect(current.totals.get(`${wallet(B)}->${wallet(C)}:SOL`)).toBeUndefined();
    expect([...current.totals.keys()].some((id) => id.startsWith(wallet(PAYER)))).toBe(false);
  });

  it("draws a role between wallets and keeps the transactions it was played in", () => {
    const { current } = projectOperation(buildIndex(files));
    expect(current.roles.get(`payer:${wallet(PAYER)}->${wallet(A)}`)).toEqual({
      id: `payer:${wallet(PAYER)}->${wallet(A)}`,
      role: "payer",
      from: wallet(PAYER),
      to: wallet(A),
      txs: [`tx:solana:${SIG1}`],
    });
    expect(current.roles.get(`cosigner:${wallet(B)}->${wallet(C)}`)?.txs).toEqual([
      `tx:solana:${SIG2}`,
    ]);
    expect(current.roles.size).toBe(2);
  });
});

describe("operation projection on the launch-desk fixture", () => {
  let files: CaseFile[];
  beforeAll(async () => {
    files = await generateLaunchDesk(1);
  }, 60_000);

  it("projects within budget, with totals equal to the ledger's sums", () => {
    const index = buildIndex(files);
    // 08-guardrails: the map opens in under 1s, and the projection is a small part of that. The
    // fastest of three builds is held to it, so one busy moment on a shared machine doesn't decide it.
    const took: number[] = [];
    let current = projectOperation(index).current;
    for (let run = 0; run < 3; run++) {
      const started = performance.now();
      current = projectOperation(index).current;
      took.push(performance.now() - started);
    }
    expect(Math.min(...took)).toBeLessThan(1000);

    const csv = files.find((file) => file.path === "data/derived/transfers.csv")?.content ?? "";
    const sums = new Map<string, bigint>();
    for (const line of csv.trim().split("\n").slice(1)) {
      const [, , , source, target, kind, lamports] = line.split(",");
      if (kind === "cosign" || !lamports) continue;
      const id = `wallet:solana:${source}->wallet:solana:${target}:SOL`;
      sums.set(id, (sums.get(id) ?? 0n) + BigInt(lamports));
    }
    // Other files repeat ledger rows (transaction notes, the wallet-history export); each pair the
    // ledger holds must sum exactly to the ledger, whatever else the case says about it.
    expect(sums.size).toBeGreaterThan(1000);
    for (const [id, units] of sums) expect(current.totals.get(id)?.units, id).toBe(units);
  }, 60_000);

  it("updates incrementally through subscribe, matching a fresh projection", () => {
    const live_ = createIncrementalIndex(files);
    const operation = projectOperation(live_.index);
    const deltas: number[] = [];
    operation.subscribe((_, delta) =>
      deltas.push(delta.flows.added.length + delta.flows.removed.length),
    );

    const ledgerFile = files.find((file) => file.path === "data/derived/transfers.csv");
    if (!ledgerFile) throw new Error("no ledger");
    const lines = ledgerFile.content.trim().split("\n");
    const shorter = [lines[0], ...lines.slice(1, -100)].join("\n");
    // The budget is the fastest of three runs (shorten, restore, shorten), so one busy moment on
    // a shared machine doesn't decide it.
    const runs: number[] = [];
    let removed = 0;
    for (const content of [shorter, ledgerFile.content, shorter]) {
      const change = live_.apply([{ type: "changed", path: ledgerFile.path, content }]);
      const started = performance.now();
      const delta = operation.changed(change);
      runs.push(performance.now() - started);
      removed += delta.flows.removed.length;
    }
    expect(Math.min(...runs)).toBeLessThan(50);
    expect(removed).toBe(200);
    expect(deltas).toHaveLength(3);

    const fresh = projectOperation(
      buildIndex(files.map((file) => (file === ledgerFile ? { ...file, content: shorter } : file))),
    );
    expect(live(operation.current)).toEqual(live(fresh.current));
  }, 60_000);
});
