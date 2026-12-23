/**
 * The crew fixture (ADR-045): twelve token launches, each by a wallet never seen before, eight of
 * them paid for by one wallet two or three steps upstream. The launch desk reuses its creators, so
 * it can't show whether a view finds a crew that doesn't. The other four launches are the ways to
 * get it wrong: one the same wallet paid only after the launch, two paid by a service that pays
 * everyone, and one with no funding on record.
 *
 *   pnpm fixtures:gen --seed 1      writes packages/fixtures/generated/crew/ (scripts/cli.ts)
 *
 * Seeded like the launch desk, so the same seed gives the same bytes. Nothing comes from a real case.
 */
import {
  addressMaker,
  csv,
  frontmatter,
  type GeneratedCase,
  type GeneratedFile,
  intIn,
  iso,
  json,
  lamports,
  pad,
  seeded,
  signature,
  slotAt,
} from "./generate.ts";

/** What stands behind a launch: `crew` and `service` before it, `late` only after it. */
export type CrewBacking = "crew" | "late" | "service" | "none";

export const CREW = {
  /** In launch order, with how many steps upstream the backer stands. */
  launches: [
    ["crew", 2],
    ["service", 1],
    ["crew", 2],
    ["crew", 3],
    ["none", 0],
    ["crew", 2],
    ["crew", 2],
    ["late", 2],
    ["crew", 3],
    ["service", 1],
    ["crew", 2],
    ["crew", 2],
  ],
  /** Wallets the service pays that launch nothing. */
  serviceCustomers: 40,
  /** 2026-06-01T00:00:00Z, and a launch every three days or so. */
  start: Date.UTC(2026, 5, 1) / 1000,
  every: 3 * 86_400,
} as const satisfies {
  launches: readonly (readonly [CrewBacking, number])[];
  [key: string]: unknown;
};

export interface CrewLaunch {
  mint: string;
  creator: string;
  backing: CrewBacking;
  /** Transfers from the backer to the creator; 0 when there is none on record. */
  steps: number;
  /** Seconds since the epoch. */
  time: number;
}

/** The case, and what is true in it, for tests to check a view against. */
export interface GeneratedCrew extends GeneratedCase {
  backer: string;
  service: string;
  launches: CrewLaunch[];
}

export async function generateCrew(seed: number): Promise<GeneratedCrew> {
  const random = seeded(seed ^ 0xc4e3);
  const nextAddress = addressMaker(random);
  const files: GeneratedFile[] = [];
  const add = (path: string, content: string) => files.push({ path, content });

  const backer = nextAddress();
  const service = nextAddress();
  const transfers: { time: number; source: string; target: string }[] = [];
  const pay = (source: string, target: string, time: number) =>
    transfers.push({ time, source, target });

  const launches = CREW.launches.map(([backing, steps], index): CrewLaunch => {
    const time = CREW.start + (index + 1) * CREW.every + intIn(random, 0, 43_200);
    const creator = nextAddress();
    if (backing !== "none") {
      // From the backer through fresh wallets to the creator, minutes apart, before the launch or
      // (late) after it.
      const path = [backing === "service" ? service : backer];
      for (let step = 1; step < steps; step++) path.push(nextAddress());
      path.push(creator);
      let paid = backing === "late" ? time + intIn(random, 3_600, 7_200) : time - 3_600 * steps;
      for (let step = 1; step < path.length; step++) {
        pay(path[step - 1] as string, path[step] as string, paid);
        paid += intIn(random, 300, 3_000);
      }
    }
    return { mint: nextAddress(), creator, backing, steps, time };
  });
  for (let index = 0; index < CREW.serviceCustomers; index++)
    pay(service, nextAddress(), CREW.start + intIn(random, 0, 12 * CREW.every));
  transfers.sort((a, b) => a.time - b.time);

  add(
    "00_CASE.md",
    `${frontmatter([
      ["case_id", "CREW-2026-001"],
      ["status", "active"],
      ["chain", "solana"],
      ["seed", String(seed)],
    ])}\n# Twelve launches\n\nAre these launches the same crew? No creator launches twice.\n`,
  );
  for (const [index, [address, label]] of [
    [backer, "Backer"],
    [service, "Service"],
  ].entries()) {
    const id = `WAL-${pad(index + 1, 3)}`;
    add(
      `entities/wallets/${id}.md`,
      `${frontmatter([
        ["type", "wallet"],
        ["id", id],
        ["address", address as string],
        ["public_label", label as string],
        ["evidence_state", "observed"],
      ])}\n# ${id}\n\n${label}\n`,
    );
  }

  // Both spellings: the first half as Burn writes a launch list, the rest as a scan saves one.
  const half = launches.length / 2;
  add(
    "data/derived/launches.json",
    json(
      launches.slice(0, half).map((launch, index) => ({
        id: `TOK-${pad(index + 1, 3)}`,
        mint: launch.mint,
        creator: launch.creator,
        created: iso(launch.time),
        slot: slotAt(launch.time),
        signature: signature(random),
      })),
    ),
  );
  add(
    "data/raw/creations-scan.json",
    json({
      scan: { program: "pump", from: iso(CREW.start) },
      creations: launches.slice(half).map((launch) => ({
        mint: launch.mint,
        creator_or_fee_payer: launch.creator,
        block_time: launch.time,
        slot: slotAt(launch.time),
        signature: signature(random),
      })),
    }),
  );
  add(
    "data/derived/transfers.csv",
    csv([
      ["signature", "slot", "block_time", "source", "target", "kind", "lamports", "fee_payer"],
      ...transfers.map(({ time, source, target }) => [
        signature(random),
        String(slotAt(time)),
        iso(time),
        source,
        target,
        "transfer",
        String(lamports(random, 100_000_000n, 20_000_000_000n)),
        source,
      ]),
    ]),
  );
  return { files, emptyFolders: [], backer, service, launches };
}
