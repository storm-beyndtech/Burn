/**
 * The worst-case fixture (08-guardrails): the inputs that break layouts and parsers, all in one
 * small case. 120-character names, empty folders and an empty file, a 10,000-row CSV with
 * zero-value transfers, a JSON file over 5MB, a note with 300 wikilinks of which half resolve to
 * nothing, right-to-left text, missing receipts and contradicting observations.
 *
 *   pnpm fixtures:gen --seed 1      writes packages/fixtures/generated/worst-case/ (scripts/cli.ts)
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
  pick,
  seeded,
  signature,
  slotAt,
} from "./generate.ts";

export const WORST_CASE = {
  nameLength: 120,
  csvRows: 10_000,
  /** The large JSON file is at least this many bytes. */
  jsonBytes: 5 * 1024 * 1024,
  wikilinks: 300,
  unresolvedLinks: 150,
  /** Every this-many CSV rows moves zero lamports. */
  zeroEvery: 25,
  start: Date.UTC(2026, 5, 1) / 1000,
} as const;

/** Exactly `length` characters, safe in a file name on every platform. */
function longName(stem: string, length: number = WORST_CASE.nameLength): string {
  let name = stem;
  while (name.length < length) name += " - draft copy";
  return name.slice(0, length).trimEnd().padEnd(length, "x");
}

export const LONG_NOTE_NAME = longName(
  "Funding trace for the second desk cluster, with the hub float loop, the loaders and every co-signed buyer",
);
export const LONG_FOLDER_NAME = longName(
  "Exports from the old vault before the folders were renamed",
);
export const LONG_LABEL = longName(
  "Co-signed buyer that also loads three creators and returns to the hub on the same day",
);

export async function generateWorstCase(seed: number): Promise<GeneratedCase> {
  const random = seeded(seed ^ 0x5eed);
  const nextAddress = addressMaker(random);
  const files: GeneratedFile[] = [];
  const add = (path: string, content: string) => files.push({ path, content });

  const wallets = Array.from({ length: 40 }, (_, index) => ({
    id: `WAL-${pad(index + 1, 3)}`,
    address: nextAddress(),
    label: index === 0 ? LONG_LABEL : `W-${index + 1}`,
  }));
  for (const wallet of wallets) {
    add(
      `entities/wallets/${wallet.id}.md`,
      `${frontmatter([
        ["type", "wallet"],
        ["id", wallet.id],
        ["address", wallet.address],
        ["public_label", wallet.label],
        ["evidence_state", "observed"],
      ])}\n# ${wallet.id}\n\n${wallet.label}\n`,
    );
  }

  // 10,000 transfers, some of zero lamports, one at the u64 ceiling.
  const known: string[] = [];
  const rows: string[][] = [
    ["signature", "slot", "block_time", "source", "target", "kind", "lamports", "fee_payer"],
  ];
  let time = WORST_CASE.start;
  for (let index = 0; index < WORST_CASE.csvRows; index++) {
    time += intIn(random, 0, 900);
    const source = pick(random, wallets);
    const target = pick(random, wallets);
    const amount =
      index % WORST_CASE.zeroEvery === 0
        ? 0n
        : index === WORST_CASE.csvRows - 1
          ? 18_446_744_073_709_551_615n
          : lamports(random);
    const sig = signature(random);
    known.push(sig);
    rows.push([
      sig,
      String(slotAt(time)),
      iso(time),
      source.address,
      target.address,
      "transfer",
      String(amount),
      pick(random, wallets).address,
    ]);
  }
  add("data/derived/transfers-10k.csv", csv(rows));

  // A trace export over 5MB, the size at which parsing moves to a worker (02-architecture).
  const hops: unknown[] = [];
  let trace = "";
  while (trace.length < WORST_CASE.jsonBytes) {
    for (let index = 0; index < 2_000; index++) {
      hops.push({
        hop: hops.length,
        from: pick(random, wallets).address,
        to: pick(random, wallets).address,
        lamports: String(lamports(random)),
        signature: signature(random),
        note: "unverified hop from a pasted export",
      });
    }
    trace = json({ trace: "TRC-001", hops });
  }
  add("traces/TRC-001-full-export.json", trace);

  // 300 wikilinks: half to notes that exist, half to nothing.
  const links = Array.from({ length: WORST_CASE.wikilinks }, (_, index) =>
    index % 2 === 0
      ? `[[${pick(random, wallets).id}]]`
      : `[[Unresolved lead ${pad(Math.floor(index / 2) + 1, 3)}]]`,
  );
  add(
    "notes/links-300.md",
    `# Every lead from the call\n\n${links.map((link, index) => `${index + 1}. ${link}`).join("\n")}\n`,
  );

  // Right-to-left text mixed with addresses and numbers.
  const rtlWallet = wallets[1] ?? wallets[0];
  add(
    "notes/rtl.md",
    `${frontmatter([
      ["type", "note"],
      ["language", "ar, he, en"],
    ])}\n# ملاحظات المحقق\n\nتم تمويل المحفظة ${rtlWallet?.address ?? ""} بمبلغ 412.5 SOL في 2026-06-03.\n\nהארנק [[WAL-002]] שלח 7,000 SOL לרכזת תוך שעה.\n\nMixed: المحفظة [[WAL-003]] → hub, 0.000005 SOL (dust).\n`,
  );

  // Missing receipts and contradicting observations.
  const missing = signature(random);
  add(
    "observations/OBS-001.md",
    // Written as real vaults write observations (ADR-031): the status says the tier, confidence is
    // a word, and the related wallets are a block list with a link and the 120-character label.
    `${frontmatter([
      ["type", "observation"],
      ["id", "OBS-001"],
      ["status", "cross-verified"],
      ["confidence", "high"],
      ["related_wallets", { block: ["[[WAL-001]]", LONG_LABEL] }],
    ])}\n# OBS-001: One loader funds the creators\n\n> [!claim observed 0.90] [[WAL-001]] funds three creators. Receipts: [[${known[0] ?? ""}]] [[${missing}]]\n> ^clm-001\n`,
  );
  add(
    "observations/OBS-002.md",
    `${frontmatter([
      ["type", "observation"],
      ["id", "OBS-002"],
      ["status", "verified"],
      ["tier", "observed"],
      ["contradicts", ["OBS-001"]],
    ])}\n# OBS-002: The creators fund themselves\n\n> [!claim derived 0.55] Contrary to [[OBS-001]], each creator's first deposit is its own. Receipts: [[${known[1] ?? ""}]]\n> ^clm-002\n`,
  );
  add(
    "observations/OBS-003.md",
    `${frontmatter([
      ["type", "observation"],
      ["id", "OBS-003"],
      ["status", "draft"],
      ["tier", "observed"],
    ])}\n# OBS-003: A claim with no receipts at all\n\n> [!claim hypothesis 0.20] The hub is run by the same operator as the loaders.\n> ^clm-003\n`,
  );

  add(`notes/${LONG_NOTE_NAME}.md`, `# ${LONG_NOTE_NAME}\n\nSee [[links-300]] and [[rtl]].\n`);
  add("notes/empty.md", "");
  add(
    "00_CASE.md",
    `${frontmatter([
      ["case_id", "SYN-WORST-001"],
      ["status", "active"],
      ["chain", "Solana"],
      ["seed", seed],
    ])}\n# SYN-WORST-001\n\nThe inputs that break things. Start with [[links-300]], [[rtl]] and [[${LONG_NOTE_NAME}]].\n`,
  );

  return {
    files: files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)),
    emptyFolders: [LONG_FOLDER_NAME, "evidence/raw/empty", "reviews"],
  };
}
