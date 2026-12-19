/**
 * The adversarial case (BW-05-10): one small synthetic case holding the traps an investigation
 * can fall into, with the answers written down. The knowledge graph, the Rust core and the M6
 * views test against the same expected ids, roles, exclusions and totals.
 *
 *   pnpm fixtures:gen --seed 1      writes packages/fixtures/generated/adversarial/ (scripts/cli.ts)
 *
 * The traps:
 *
 * - **A sponsor who funds nobody.** SPONSOR pays the fees for three wallets' transactions and
 *   never sends them a lamport. Paying a fee is a role (`pays-fee-for`), not a link of funds.
 * - **A genuine transfer.** FUNDER sends ALICE 2.5 SOL.
 * - **Two identical legs in one transaction.** ALICE sends SINK 0.75 SOL twice in one
 *   transaction: two transfers, 1.5 SOL, not one leg read twice.
 * - **A missing interval.** ALICE's history was fetched in two windows with three days between
 *   them; nothing is known about those days, which isn't the same as nothing happening.
 * - **A contradicting explanation.** OBS-001 says SPONSOR funds BOB and CAROL, citing a
 *   transaction SPONSOR only paid the fee for; OBS-002 contradicts it.
 * - **A later matching transfer.** After the gap, DAVE sends SINK exactly 2.5 SOL, the amount
 *   FUNDER sent ALICE. Matching amounts link nothing: DAVE is unrelated to FUNDER.
 *
 * `expected` is the ground truth, from the model below, never from reading the files back. Ids
 * are given as chain values (addresses, signatures, note ids), so any reader in any language
 * can map them to its own.
 *
 * Seeded like the other fixtures: addresses and signatures come from the seed, so the same seed
 * gives the same bytes. Amounts and times are fixed, because the traps depend on them.
 */
import {
  addressMaker,
  csv,
  frontmatter,
  type GeneratedCase,
  type GeneratedFile,
  iso,
  json,
  seeded,
  signature,
  slotAt,
  sol,
  solExact,
} from "./generate.ts";

export const ADVERSARIAL = {
  start: Date.UTC(2026, 6, 1) / 1000,
  /** The days ALICE's history wasn't fetched: from the end of day 2 to the start of day 5. */
  gap: { fromDay: 2, toDay: 5 },
  end: Date.UTC(2026, 6, 8) / 1000,
} as const;

const HOUR = 3_600;
const DAY = 24 * HOUR;
const SOL = 1_000_000_000n;

const NAMES = ["FUNDER", "SPONSOR", "ALICE", "BOB", "CAROL", "SINK", "DAVE"] as const;
export type WalletName = (typeof NAMES)[number];

interface Leg {
  source: WalletName;
  target: WalletName;
  kind: "transfer" | "cosign";
  lamports: bigint;
}

interface Transaction {
  name: string;
  time: number;
  feePayer: WalletName;
  /** Who signed, as the transaction note states it (the fee payer always signs). */
  signers: WalletName[];
  legs: Leg[];
}

/** The model the files are written from, and the answers are read from. */
const TRANSACTIONS: Transaction[] = [
  {
    name: "T1-genuine",
    time: ADVERSARIAL.start + 2 * HOUR,
    feePayer: "FUNDER",
    signers: ["FUNDER"],
    legs: [{ source: "FUNDER", target: "ALICE", kind: "transfer", lamports: 25n * (SOL / 10n) }],
  },
  {
    name: "T2-sponsored",
    time: ADVERSARIAL.start + 5 * HOUR,
    feePayer: "SPONSOR",
    signers: ["SPONSOR", "BOB"],
    legs: [{ source: "BOB", target: "CAROL", kind: "transfer", lamports: SOL }],
  },
  {
    name: "T3-sponsored-cosigned",
    time: ADVERSARIAL.start + DAY + 3 * HOUR,
    feePayer: "SPONSOR",
    signers: ["SPONSOR", "CAROL", "BOB"],
    legs: [
      { source: "CAROL", target: "BOB", kind: "transfer", lamports: 4n * (SOL / 10n) },
      { source: "BOB", target: "CAROL", kind: "cosign", lamports: 0n },
    ],
  },
  {
    name: "T4-sponsored",
    time: ADVERSARIAL.start + DAY + 9 * HOUR,
    feePayer: "SPONSOR",
    signers: ["SPONSOR", "ALICE"],
    legs: [{ source: "ALICE", target: "BOB", kind: "transfer", lamports: SOL / 10n }],
  },
  {
    name: "T5-identical-legs",
    time: ADVERSARIAL.start + 2 * DAY - HOUR,
    feePayer: "ALICE",
    signers: ["ALICE"],
    legs: [
      { source: "ALICE", target: "SINK", kind: "transfer", lamports: 75n * (SOL / 100n) },
      { source: "ALICE", target: "SINK", kind: "transfer", lamports: 75n * (SOL / 100n) },
    ],
  },
  {
    name: "T6-later-matching",
    time: ADVERSARIAL.start + 6 * DAY,
    feePayer: "DAVE",
    signers: ["DAVE"],
    legs: [{ source: "DAVE", target: "SINK", kind: "transfer", lamports: 25n * (SOL / 10n) }],
  },
];

/** The answers, as the golden file states them. */
export interface AdversarialExpected {
  seed: number;
  wallets: Record<WalletName, string>;
  transactions: Record<string, string>;
  /** One per transfer row, in table order: a `funds` edge each, identical legs included. */
  funds: { from: WalletName; to: WalletName; tx: string; lamports: string }[];
  /** Roles a wallet played in a transaction; none of them moves funds. */
  roles: {
    kind: "pays-fee-for" | "signs" | "cosigns";
    from: WalletName;
    to: WalletName | null;
    tx: string;
  }[];
  /** Funds totals per sender and receiver: `funds` edges only. */
  totals: { from: WalletName; to: WalletName; lamports: string; transfers: number }[];
  /** What a careful reader must not conclude: no path of `funds` edges runs from `from` to `to`. */
  exclusions: { trap: string; from: WalletName; to: WalletName }[];
  /** Windows nothing was fetched for, by the wallet whose history has the hole. */
  missingIntervals: { wallet: WalletName; from: string; to: string }[];
  /** Observation records that contradict another. */
  contradictions: { from: string; to: string }[];
}

export interface AdversarialCase extends GeneratedCase {
  expected: AdversarialExpected;
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function generateAdversarial(seed: number): AdversarialCase {
  const random = seeded(seed ^ 0xad5e);
  const nextAddress = addressMaker(random);
  const address = Object.fromEntries(NAMES.map((name) => [name, nextAddress()])) as Record<
    WalletName,
    string
  >;
  const sig = Object.fromEntries(TRANSACTIONS.map((tx) => [tx.name, signature(random)]));
  const files: GeneratedFile[] = [];
  const add = (path: string, content: string) => files.push({ path, content });
  const note = (name: WalletName) => `WAL-${String(NAMES.indexOf(name) + 1).padStart(3, "0")}`;

  for (const name of NAMES) {
    add(
      `entities/wallets/${note(name)}.md`,
      `${frontmatter([
        ["type", "wallet"],
        ["id", note(name)],
        ["address", address[name]],
        ["public_label", name],
        ["evidence_state", "observed"],
      ])}\n# ${name}\n`,
    );
  }

  // Every leg, one row each: the two identical legs of T5 are two rows.
  const rows: string[][] = [
    ["signature", "slot", "block_time", "source", "target", "kind", "lamports", "fee_payer"],
  ];
  for (const tx of TRANSACTIONS) {
    for (const leg of tx.legs) {
      rows.push([
        sig[tx.name] ?? "",
        String(slotAt(tx.time)),
        iso(tx.time),
        address[leg.source],
        address[leg.target],
        leg.kind,
        leg.kind === "cosign" ? "" : String(leg.lamports),
        address[tx.feePayer],
      ]);
    }
  }
  add("data/derived/transfers.csv", csv(rows));

  // The sponsored transaction OBS-001 misreads, as a transaction note with its signers. It
  // repeats a row of the table; the index reads that transfer once.
  const t2 = TRANSACTIONS[1] as Transaction;
  const t2leg = t2.legs[0] as Leg;
  add(
    "entities/transactions/TX-001.md",
    `${frontmatter([
      ["type", "transaction"],
      ["id", "TX-001"],
      ["signature", sig[t2.name] ?? ""],
      ["slot", slotAt(t2.time)],
      ["timestamp", iso(t2.time)],
      ["from_wallet", `[[${note(t2leg.source)}]]`],
      ["to_wallet", { block: [`[[${note(t2leg.target)}]]`] }],
      ["asset", "SOL"],
      ["amount", { raw: solExact(t2leg.lamports) }],
      ["fee_payer", `[[${note(t2.feePayer)}]]`],
      ["signers", { block: t2.signers.map((name) => `[[${note(name)}]]`) }],
      ["evidence_state", "cross-verified"],
    ])}\n# TX-001\n\nBOB sent CAROL ${sol(t2leg.lamports)} SOL. SPONSOR paid the fee and moved nothing.\n`,
  );

  // The missing interval: what was fetched for ALICE, and so what wasn't.
  const gapFrom = ADVERSARIAL.start + ADVERSARIAL.gap.fromDay * DAY;
  const gapTo = ADVERSARIAL.start + ADVERSARIAL.gap.toDay * DAY;
  add(
    "data/derived/coverage.json",
    json({
      wallet: address.ALICE,
      fetched: [
        { from: iso(ADVERSARIAL.start), to: iso(gapFrom) },
        { from: iso(gapTo), to: iso(ADVERSARIAL.end) },
      ],
    }),
  );

  // The contradicting explanation.
  add(
    "observations/OBS-001.md",
    `${frontmatter([
      ["type", "observation"],
      ["id", "OBS-001"],
      ["status", "draft"],
      ["tier", "observed"],
    ])}\n# OBS-001: SPONSOR funds BOB and CAROL\n\n> [!claim hypothesis 0.40] [[${note("SPONSOR")}]] funds [[${note("BOB")}]] and [[${note("CAROL")}]]: it pays for their transactions. Receipts: [[${sig[t2.name]}]]\n> ^clm-001\n`,
  );
  add(
    "observations/OBS-002.md",
    `${frontmatter([
      ["type", "observation"],
      ["id", "OBS-002"],
      ["status", "verified"],
      ["tier", "observed"],
      ["contradicts", ["OBS-001"]],
    ])}\n# OBS-002: SPONSOR pays fees and moves nothing\n\n> [!claim observed 0.90] Contrary to [[OBS-001]], [[${note("SPONSOR")}]] is the fee payer of these transactions and sends no lamports in any of them. Receipts: [[${sig[t2.name]}]] [[${sig["T3-sponsored-cosigned"]}]] [[${sig["T4-sponsored"]}]]\n> ^clm-002\n`,
  );

  add(
    "00_CASE.md",
    `${frontmatter([
      ["case_id", "SYN-ADVERSARIAL-001"],
      ["status", "active"],
      ["chain", "Solana"],
      ["seed", seed],
    ])}\n# SYN-ADVERSARIAL-001\n\nSix traps in one case. Read [[OBS-001]] and [[OBS-002]], and [[TX-001]].\n`,
  );

  // ---- the answers ----
  const funds = TRANSACTIONS.flatMap((tx) =>
    tx.legs
      .filter((leg) => leg.kind === "transfer")
      .map((leg) => ({
        from: leg.source,
        to: leg.target,
        tx: sig[tx.name] ?? "",
        lamports: String(leg.lamports),
      })),
  );
  const roles: AdversarialExpected["roles"] = [];
  for (const tx of TRANSACTIONS) {
    roles.push({ kind: "pays-fee-for", from: tx.feePayer, to: null, tx: sig[tx.name] ?? "" });
    for (const leg of tx.legs.filter((leg) => leg.kind === "cosign"))
      roles.push({ kind: "cosigns", from: leg.source, to: leg.target, tx: sig[tx.name] ?? "" });
  }
  // Signers are stated only where a transaction note states them: TX-001.
  for (const name of t2.signers)
    roles.push({ kind: "signs", from: name, to: null, tx: sig[t2.name] ?? "" });
  roles.sort((a, b) => byText(a.kind, b.kind) || byText(a.tx, b.tx) || byText(a.from, b.from));

  const sums = new Map<string, { lamports: bigint; transfers: number }>();
  for (const leg of funds) {
    const key = `${leg.from}>${leg.to}`;
    const sum = sums.get(key) ?? { lamports: 0n, transfers: 0 };
    sum.lamports += BigInt(leg.lamports);
    sum.transfers += 1;
    sums.set(key, sum);
  }
  const totals = [...sums]
    .sort(([a], [b]) => byText(a, b))
    .map(([key, sum]) => {
      const [from, to] = key.split(">") as [WalletName, WalletName];
      return { from, to, lamports: String(sum.lamports), transfers: sum.transfers };
    });

  const expected: AdversarialExpected = {
    seed,
    wallets: address,
    transactions: sig,
    funds,
    roles,
    totals,
    exclusions: [
      ...(["ALICE", "BOB", "CAROL"] as const).map((to) => ({
        trap: "a fee payer who sponsors wallets without funding them",
        from: "SPONSOR" as const,
        to,
      })),
      { trap: "a later transfer that matches an earlier amount", from: "FUNDER", to: "DAVE" },
    ],
    missingIntervals: [{ wallet: "ALICE", from: iso(gapFrom), to: iso(gapTo) }],
    contradictions: [{ from: "OBS-002", to: "OBS-001" }],
  };

  return {
    files: files.sort((a, b) => byText(a.path, b.path)),
    emptyFolders: [],
    expected,
  };
}

/** The golden file's text: the answers, with stable formatting. */
export const expectedJson = (expected: AdversarialExpected) => json(expected);
