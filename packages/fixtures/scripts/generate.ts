/**
 * The launch-desk fixture (08-guardrails, "Fixtures: real shape, never tidy"): a synthetic case
 * folder shaped like a real launch-desk investigation vault, at real scale, from a seed.
 *
 *   pnpm fixtures:gen --seed 1      writes packages/fixtures/generated/launch-desk/ (scripts/cli.ts)
 *
 * The same seed gives the same bytes on every machine: one seeded generator, fixed dates, no
 * locale-dependent sorting and no clock. Every address, signature, amount and name is random;
 * nothing comes from a real case. The layout is described in ../README.md.
 */

export interface GeneratedFile {
  path: string;
  content: string;
}

/** A generated case folder. Empty folders can't be files, so they're listed apart. */
export interface GeneratedCase {
  files: GeneratedFile[];
  emptyFolders: string[];
}

/** Scale, from 08-guardrails. */
export const LAUNCH_DESK = {
  deskWallets: 76,
  cosignedWallets: 1_400,
  loaders: 350,
  tokens: 120,
  transactions: 22_000,
  observations: 40,
  /** Transaction notes, each repeating one row of transfers.csv. */
  transactionNotes: 12,
  /** Rows in the hub's wallet-history export, one explorer page run. */
  exportRows: 1_000,
  agentRuns: 2_000,
  /** 2026-06-01T00:00:00Z to 2026-11-01T00:00:00Z: five months. */
  start: Date.UTC(2026, 5, 1) / 1000,
  end: Date.UTC(2026, 10, 1) / 1000,
  /** 0.000005 SOL to 7,000 SOL, in lamports. */
  minLamports: 5_000n,
  maxLamports: 7_000_000_000_000n,
} as const;

// ---------------------------------------------------------------------------------------------
// Seeded randomness (splitmix32 seeding sfc32): fast, and identical in every JS engine.

export type Random = () => number;

export function seeded(seed: number): Random {
  let state = seed >>> 0;
  const split = () => {
    state = (state + 0x9e3779b9) | 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    return (z ^ (z >>> 16)) >>> 0;
  };
  let a = split();
  let b = split();
  let c = split();
  let d = split();
  return () => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
}

export const intIn = (random: Random, low: number, high: number) =>
  low + Math.floor(random() * (high - low + 1));

export function pick<T>(random: Random, items: readonly T[]): T {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) throw new Error("pick from an empty list");
  return item;
}

export const pad = (value: number, width: number) => String(value).padStart(width, "0");

// ---------------------------------------------------------------------------------------------
// Chain-shaped values.

const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export function base58(bytes: Uint8Array): string {
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) | BigInt(byte);
  let text = "";
  while (value > 0n) {
    text = BASE58[Number(value % 58n)] + text;
    value /= 58n;
  }
  for (const byte of bytes) {
    if (byte !== 0) break;
    text = `1${text}`;
  }
  return text;
}

export const randomBytes = (random: Random, length: number) =>
  Uint8Array.from({ length }, () => Math.floor(random() * 256));

/** A full 44-character public key, never seen before in this case. */
export function addressMaker(random: Random) {
  const seen = new Set<string>();
  return () => {
    for (;;) {
      const address = base58(randomBytes(random, 32));
      if (address.length === 44 && !seen.has(address)) {
        seen.add(address);
        return address;
      }
    }
  };
}

export const signature = (random: Random) => base58(randomBytes(random, 64));

/** Log-uniform lamports between the guardrail bounds, so tiny dust and whale moves both appear. */
export function lamports(
  random: Random,
  low: bigint = LAUNCH_DESK.minLamports,
  high: bigint = LAUNCH_DESK.maxLamports,
): bigint {
  const span = Math.log(Number(high)) - Math.log(Number(low));
  const value = BigInt(Math.round(Math.exp(Math.log(Number(low)) + random() * span)));
  return value < low ? low : value > high ? high : value;
}

/** Lamports as SOL text, exact: 9 decimals, trailing zeros trimmed. */
export function sol(value: bigint): string {
  const whole = value / 1_000_000_000n;
  const fraction = (value % 1_000_000_000n).toString().padStart(9, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : `${whole}`;
}

const SLOT_AT_START = 395_000_000;
export const slotAt = (seconds: number) =>
  SLOT_AT_START + Math.floor((seconds - LAUNCH_DESK.start) * 2.5);
export const iso = (seconds: number) =>
  new Date(seconds * 1000).toISOString().replace(".000Z", "Z");
export const day = (seconds: number) => iso(seconds).slice(0, 10);

// ---------------------------------------------------------------------------------------------
// The case.

interface Wallet {
  id: string;
  label: string;
  address: string;
  group: "desk" | "loader" | "cosigned";
  role: string;
}

interface Leg {
  source: Wallet;
  target: Wallet;
  kind: "transfer" | "wsol_close" | "create_fund" | "buy_fund" | "return";
  lamports: bigint;
}

interface Transaction {
  signature: string;
  time: number;
  feePayer: Wallet;
  legs: Leg[];
}

const csvCell = (value: string) =>
  /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
export const csv = (rows: string[][]) =>
  `${rows.map((row) => row.map(csvCell).join(",")).join("\n")}\n`;
export const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
/** YAML scalars: bare when YAML reads them back as the same string, quoted otherwise. */
const yamlScalar = (value: string | number) =>
  typeof value === "number" ||
  (/^[A-Za-z][\w ./()-]*$/.test(value) && !/^(true|false|yes|no|on|off|null|y|n)$/i.test(value))
    ? `${value}`
    : JSON.stringify(value);
/**
 * A frontmatter value: a scalar, an inline list, a block list (`key:` then `- item` lines, as real
 * vaults write their links), or text written exactly as given (`0.918524820`, which a number would
 * lose).
 */
export type FrontmatterValue = string | number | string[] | { block: string[] } | { raw: string };
export const frontmatter = (fields: [string, FrontmatterValue][]) =>
  `---\n${fields
    .map(([key, value]) =>
      Array.isArray(value)
        ? `${key}: [${value.map((item) => JSON.stringify(item)).join(", ")}]`
        : typeof value === "object" && "block" in value
          ? value.block.length
            ? `${key}:\n${value.block.map((item) => `  - ${JSON.stringify(item)}`).join("\n")}`
            : `${key}: []`
          : typeof value === "object"
            ? `${key}: ${value.raw}`
            : `${key}: ${yamlScalar(value)}`,
    )
    .join("\n")}\n---\n`;

/** Lamports as SOL with all nine places, as chain reads write it (`0.918524820`). */
export const solExact = (value: bigint) => {
  const sign = value < 0n ? "-" : "";
  const magnitude = value < 0n ? -value : value;
  return `${sign}${magnitude / 1_000_000_000n}.${(magnitude % 1_000_000_000n).toString().padStart(9, "0")}`;
};

/** A stated confidence as the words real vaults use (ADR-031). */
const confidenceWord = (value: number) =>
  value >= 0.75 ? "high" : value >= 0.5 ? "medium" : "low";

/** Wrapped SOL's mint: wallet-history exports name it as a SOL row's token. */
const WRAPPED_SOL = "So11111111111111111111111111111111111111112";

export async function generateLaunchDesk(seed: number): Promise<GeneratedFile[]> {
  const random = seeded(seed);
  const nextAddress = addressMaker(random);
  const files: GeneratedFile[] = [];
  const add = (path: string, content: string) => files.push({ path, content });

  // Wallets. The desk holds a hub, deployers and sinks; loaders feed co-signed wallets.
  const deskRoles = (index: number) =>
    index === 0 ? "hub" : index <= 24 ? `creator ${index}` : index <= 30 ? "sink" : "desk";
  const desk: Wallet[] = Array.from({ length: LAUNCH_DESK.deskWallets }, (_, index) => ({
    id: `WAL-${pad(index + 1, 3)}`,
    label: index === 0 ? "Hub H" : `D-${index}`,
    address: nextAddress(),
    group: "desk",
    role: deskRoles(index),
  }));
  const loaders: Wallet[] = Array.from({ length: LAUNCH_DESK.loaders }, (_, index) => ({
    id: `INT-${pad(index + 1, 3)}`,
    label: `L-${index + 1}`,
    address: nextAddress(),
    group: "loader",
    role: "loader",
  }));
  const cosigned: Wallet[] = Array.from({ length: LAUNCH_DESK.cosignedWallets }, (_, index) => ({
    id: `CSW-${pad(index + 1, 4)}`,
    label: `C-${index + 1}`,
    address: nextAddress(),
    group: "cosigned",
    role: "co-signed buyer",
  }));
  const hub = desk[0] as Wallet;
  const creators = desk.filter((wallet) => wallet.role.startsWith("creator"));
  const sinks = desk.filter((wallet) => wallet.role === "sink");

  // Transactions: time-ordered, one to twelve legs each. A co-signed wallet's own moves are
  // mostly paid for by a desk wallet: the graph reads that as a `pays-fee-for` edge from the desk
  // wallet to the transaction, never as a link between the two wallets.
  const times = Array.from({ length: LAUNCH_DESK.transactions }, () =>
    intIn(random, LAUNCH_DESK.start, LAUNCH_DESK.end - 1),
  ).sort((a, b) => a - b);
  const transactions: Transaction[] = times.map((time) => {
    const shape = random();
    const legs: Leg[] = [];
    let feePayer: Wallet;
    if (shape < 0.3) {
      // A loader fans SOL out to co-signed wallets.
      const loader = pick(random, loaders);
      feePayer = loader;
      for (let leg = intIn(random, 2, 12); leg > 0; leg--) {
        legs.push({
          source: loader,
          target: pick(random, cosigned),
          kind: "transfer",
          lamports: lamports(random),
        });
      }
    } else if (shape < 0.55) {
      // A co-signed wallet buys into a desk coin; a desk wallet pays the fee.
      const buyer = pick(random, cosigned);
      feePayer = random() < 0.8 ? pick(random, desk) : buyer;
      for (let leg = intIn(random, 1, 6); leg > 0; leg--) {
        legs.push({
          source: buyer,
          target: pick(random, creators),
          kind: "buy_fund",
          lamports: lamports(random),
        });
      }
    } else if (shape < 0.75) {
      // Co-signed wallets return funds to the desk.
      const from = pick(random, cosigned);
      feePayer = random() < 0.7 ? pick(random, desk) : from;
      for (let leg = intIn(random, 1, 4); leg > 0; leg--) {
        legs.push({
          source: from,
          target: pick(random, [...sinks, hub]),
          kind: "return",
          lamports: lamports(random),
        });
      }
    } else if (shape < 0.9) {
      // The hub's float loop with the desk.
      feePayer = hub;
      for (let leg = intIn(random, 2, 9); leg > 0; leg--) {
        const peer = pick(random, desk.slice(1));
        legs.push(
          random() < 0.5
            ? {
                source: hub,
                target: peer,
                kind: "transfer",
                lamports: lamports(random, 100_000_000n, 200_000_000_000n),
              }
            : {
                source: peer,
                target: hub,
                kind: "transfer",
                lamports: lamports(random, 100_000_000n, 200_000_000_000n),
              },
        );
      }
    } else {
      // A creator is funded just before a create, partly from a closed wSOL account.
      const creator = pick(random, creators);
      const loader = pick(random, loaders);
      feePayer = loader;
      legs.push({
        source: loader,
        target: creator,
        kind: "create_fund",
        lamports: lamports(random),
      });
      if (random() < 0.6) {
        legs.push({
          source: pick(random, cosigned),
          target: creator,
          kind: "wsol_close",
          lamports: lamports(random),
        });
      }
    }
    return { signature: signature(random), time, feePayer, legs };
  });

  // Funders: the first inbound transfer per wallet. Some wallets get two funders in the same
  // block, the "duplicate funders" every real case has.
  const funders = new Map<
    string,
    { funder: string; lamports: string; signature: string; time: string }[]
  >();
  for (const tx of transactions) {
    for (const leg of tx.legs) {
      const entry = {
        funder: leg.source.address,
        lamports: String(leg.lamports),
        signature: tx.signature,
        time: iso(tx.time),
      };
      const known = funders.get(leg.target.address);
      if (!known) funders.set(leg.target.address, [entry]);
      else if (
        known[0]?.signature === tx.signature &&
        known[0].funder !== entry.funder &&
        known.length < 2
      )
        known.push(entry);
    }
  }
  // Make sure the duplicates exist even if the draw had none.
  for (const wallet of cosigned.slice(0, 30)) {
    const first = funders.get(wallet.address)?.[0];
    if (first && (funders.get(wallet.address)?.length ?? 0) < 2) {
      funders.get(wallet.address)?.push({ ...first, funder: pick(random, loaders).address });
    }
  }

  // Tokens created by the desk's creators.
  const tokens = Array.from({ length: LAUNCH_DESK.tokens }, (_, index) => {
    const created = intIn(random, LAUNCH_DESK.start, LAUNCH_DESK.end - 1);
    return {
      id: `TOK-${pad(index + 1, 3)}`,
      mint: nextAddress(),
      creator: pick(random, creators).id,
      created: iso(created),
      slot: slotAt(created),
      signature: signature(random),
    };
  });

  const walletsById = new Map(
    [...desk, ...loaders, ...cosigned].map((wallet) => [wallet.id, wallet]),
  );
  const linkFor = (wallet: Wallet) =>
    wallet.group === "cosigned" ? wallet.address : `[[${wallet.id}]]`;

  // ---- derived data ----
  add(
    "data/derived/entity_index.csv",
    csv([
      ["id", "public_label", "address", "group"],
      ...[...walletsById.values()].map((w) => [w.id, w.label, w.address, w.group]),
    ]),
  );
  const legRows: string[][] = [
    ["signature", "slot", "block_time", "source", "target", "kind", "lamports", "fee_payer"],
  ];
  for (const tx of transactions) {
    for (const leg of tx.legs) {
      legRows.push([
        tx.signature,
        String(slotAt(tx.time)),
        iso(tx.time),
        leg.source.address,
        leg.target.address,
        leg.kind,
        String(leg.lamports),
        tx.feePayer.address,
      ]);
    }
  }
  add("data/derived/transfers.csv", csv(legRows));
  add("data/derived/funder_map.json", json(Object.fromEntries(funders)));
  add("data/derived/desk_coins.json", json(tokens));
  add(
    "data/derived/hub.json",
    json({
      hub: hub.address,
      peers: desk.slice(1).map((peer) => {
        let out = 0n;
        let back = 0n;
        for (const tx of transactions) {
          for (const leg of tx.legs) {
            if (leg.source === hub && leg.target === peer) out += leg.lamports;
            if (leg.source === peer && leg.target === hub) back += leg.lamports;
          }
        }
        return { address: peer.address, out_lamports: String(out), back_lamports: String(back) };
      }),
    }),
  );
  add(
    "queries/dune/Q-HANDOFF-001-token-transfers.sql",
    "-- Token transfers from desk creators to wallets that only ever sell.\nselect * from tokens_solana.transfers\nwhere from_owner in (select address from desk_creators)\n",
  );

  // ---- entity notes ----
  for (const wallet of [...desk, ...loaders]) {
    const first = funders.get(wallet.address)?.[0];
    const folder = wallet.group === "desk" ? "wallets" : "intermediaries";
    add(
      `entities/${folder}/${wallet.id}.md`,
      `${frontmatter([
        ["type", wallet.group === "desk" ? "wallet" : "intermediary"],
        ["id", wallet.id],
        ["address", wallet.address],
        ["public_label", wallet.label],
        ["classification", wallet.role],
        ["evidence_state", "observed"],
        [
          "first_funder",
          first ? `transfer ${first.funder} ${sol(BigInt(first.lamports))}` : "none in window",
        ],
        ["first_seen", first ? first.time : "not measured"],
        ["fund_flow_in", "see data/derived/transfers.csv"],
      ])}\n# ${wallet.id}\n\n## Observation\n${first ? `First funded ${sol(BigInt(first.lamports))} SOL on ${day(Date.parse(first.time) / 1000)}.` : "No inbound transfer in the window."}\n\n## Notes\nRole: ${wallet.role}. Funded by ${first ? first.funder : "unknown"}.\n`,
    );
  }

  // ---- transaction notes, as real vaults write them (ADR-031) ----
  // The first single-transfer transactions a desk wallet or loader sent, each a TX note that
  // repeats a row of transfers.csv; the index reads the transfer once.
  const noted = transactions
    .filter((tx) => tx.legs.length === 1 && tx.legs[0]?.source.group !== "cosigned")
    .slice(0, LAUNCH_DESK.transactionNotes);
  const txNotes = noted.map((tx, index) => ({ id: `TX-${pad(index + 1, 3)}`, tx }));
  const quoted = (wallet: Wallet) => linkFor(wallet);
  for (const [index, { id, tx }] of txNotes.entries()) {
    const leg = tx.legs[0] as Leg;
    const signers = [...new Set([tx.feePayer, leg.source])];
    // Every third note gives verified lamports beside a rounded display amount, as chain-read
    // notes do; the rest give the exact SOL amount.
    const amount: [string, FrontmatterValue][] =
      index % 3 === 2
        ? [
            ["amount_observed", { raw: (Number(leg.lamports) / 1e9).toFixed(6) }],
            ["amount_lamports_verified", { raw: String(leg.lamports) }],
            ["amount_sol_verified", { raw: solExact(leg.lamports) }],
          ]
        : [["amount", { raw: solExact(leg.lamports) }]];
    add(
      `entities/transactions/${id}.md`,
      `${frontmatter([
        ["type", "transaction"],
        ["id", id],
        ["signature", tx.signature],
        ["slot", slotAt(tx.time)],
        ["timestamp", iso(tx.time)],
        ["from_wallet", quoted(leg.source)],
        ["to_wallet", { block: [quoted(leg.target)] }],
        ["asset", "SOL"],
        ...amount,
        ["fee", { raw: "0.000005" }],
        ["fee_payer", quoted(tx.feePayer)],
        ["signers", { block: signers.map(quoted) }],
        ["signer_count", signers.length],
        ["programs", { block: ["System Program"] }],
        ["evidence_state", "cross-verified"],
        ["source", "synthetic chain read"],
        ["orb_type", "transfer"],
      ])}\n# ${id}\n\n## Transfer\n${leg.source.label} sent ${sol(leg.lamports)} SOL to ${leg.target.label}, fee paid by ${tx.feePayer.label}.\n`,
    );
  }

  // A wallet-history export of the hub's first transfers, as explorers page them: signed SOL
  // amounts, the running balance, and the same transfers transfers.csv holds.
  const hubRows: string[][] = [
    [
      "Date/Time",
      "Signature",
      "Type",
      "Token",
      "Token Address",
      "Amount",
      "Post Balance",
      "From",
      "To",
    ],
  ];
  let hubBalance = 0n;
  for (const tx of transactions) {
    for (const leg of tx.legs) {
      if (leg.source !== hub && leg.target !== hub) continue;
      if (hubRows.length > LAUNCH_DESK.exportRows) break;
      const change = leg.source === hub ? -leg.lamports : leg.lamports;
      hubBalance += change;
      hubRows.push([
        new Date(tx.time * 1000).toISOString(),
        tx.signature,
        "Generic",
        "SOL",
        WRAPPED_SOL,
        solExact(change),
        solExact(hubBalance),
        leg.source.address,
        leg.target.address,
      ]);
    }
  }
  add(`data/raw/orb/${hub.id}.csv`, csv(hubRows));

  // ---- observations: claims with receipts, some missing; contradicting pairs ----
  const citations = (count: number) =>
    Array.from({ length: count }, () =>
      random() < 0.1
        ? signature(random) /* a receipt that isn't in the case */
        : pick(random, transactions).signature,
    );
  // An observation is read from the chain, so it is always observed (ADR-031); its claim block
  // carries the tier of what it argues, which can be derived or a hypothesis.
  const tiers = ["observed", "derived", "hypothesis"] as const;
  /** What an agent may have proposed: it can never create an observed record (ADR-026). */
  const proposable: string[] = [];
  for (let index = 1; index <= LAUNCH_DESK.observations; index++) {
    const id = `OBS-${pad(index, 3)}`;
    const tier = pick(random, tiers);
    if (tier !== "observed") proposable.push(id);
    const subjects = Array.from({ length: intIn(random, 2, 6) }, () =>
      pick(random, [...desk, ...loaders]),
    );
    const contradicts = index % 10 === 0 ? [`OBS-${pad(index - 1, 3)}`] : [];
    // Every fourth observation supports a hypothesis.
    const supports = index % 4 === 0 ? [`HYP-${pad(((index / 4) % 3) + 1, 3)}`] : [];
    const confidence = (intIn(random, 30, 95) / 100).toFixed(2);
    const cited = citations(intIn(random, 1, 8));
    const drawn = pick(random, ["verified", "cross-verified", "draft"] as const);
    // Odd observations are written as real vaults write them (ADR-031): no `tier`, a checked
    // `status`, a confidence word, an `evidence_basis`, and block lists of links beside a plain
    // label. The rest keep Burn's own fields, `tier: observed` and a numeric confidence, and some
    // are drafts: written down, not yet checked.
    const real = index % 2 === 1;
    const transaction = txNotes[index % txNotes.length]?.id ?? "TX-001";
    const fields: [string, FrontmatterValue][] = real
      ? [
          ["status", drawn === "draft" ? "verified" : drawn],
          ["confidence", confidenceWord(Number(confidence))],
          ["evidence_basis", "synthetic chain read; data/derived/transfers.csv"],
          [
            "related_wallets",
            {
              block: [
                ...subjects.map((wallet) => `[[${wallet.id}]]`),
                subjects[0]?.label ?? "Hub H",
              ],
            },
          ],
          ["related_transactions", { block: [`[[${transaction}]]`] }],
        ]
      : [
          ["status", drawn],
          ["tier", "observed"],
          ["confidence", Number(confidence)],
          ["related_wallets", subjects.map((wallet) => wallet.id)],
        ];
    add(
      `observations/${id}.md`,
      `${frontmatter([
        ["type", "observation"],
        ["id", id],
        ...fields,
        ...(contradicts.length ? ([["contradicts", contradicts]] as [string, string[]][]) : []),
        ...(supports.length ? ([["supports", supports]] as [string, string[]][]) : []),
      ])}\n# ${id}: ${contradicts.length ? "The desk is not one operator" : `${subjects[0]?.label ?? "Desk"} moves with the desk`}\n\n## Observation\n${subjects.map((wallet) => `- ${linkFor(wallet)} (${wallet.role})`).join("\n")}\n\n> [!claim ${tier} ${confidence}] ${contradicts.length ? `Contrary to [[${contradicts[0]}]], these wallets` : "These wallets"} ${contradicts.length ? "show no common fee payer" : "share fee payers and funders"}. Receipts: ${cited.map((sig) => `[[${sig}]]`).join(" ")}\n> ^clm-${pad(index, 3)}\n\n## Evidence\ndata/derived/transfers.csv; data/derived/funder_map.json${real ? `; transaction \`[[${transaction}]]\`` : ""}\n\n## What this does not establish\nCommon ownership. Shared fee payers can be a service.\n`,
    );
  }

  // ---- hypothesis records: what each one rests on, for and against ----
  // The replay's statuses (ADR-031): evidence weakens a hypothesis or closes it.
  const hypotheses = [
    { id: "HYP-001", title: "Common control of the desk", status: "weakened", confidence: 0.45 },
    {
      id: "HYP-002",
      title: "Service or tool infrastructure",
      status: "closed",
      confidence: "low",
    },
    {
      id: "HYP-003",
      title: "Token hand-offs to sell-only wallets",
      status: "open",
      confidence: 0.7,
    },
  ];
  hypotheses.forEach((hypothesis, slot) => {
    const supportedBy = Array.from({ length: LAUNCH_DESK.observations }, (_, at) => at + 1)
      .filter((index) => index % 4 === 0 && (index / 4) % 3 === slot)
      .map((index) => `OBS-${pad(index, 3)}`);
    const contradictedBy =
      slot === 0
        ? Array.from(
            { length: LAUNCH_DESK.observations / 10 },
            (_, at) => `OBS-${pad((at + 1) * 10, 3)}`,
          )
        : [];
    add(
      `hypotheses/${hypothesis.id}.md`,
      `${frontmatter([
        ["type", "hypothesis"],
        ["id", hypothesis.id],
        ["status", hypothesis.status],
        ["confidence", hypothesis.confidence],
        ["supports", supportedBy],
        ["contradicts", contradictedBy],
      ])}\n# ${hypothesis.title}\n\nSee [[02_HYPOTHESES]] for the tests that would move it.\n`,
    );
  });

  // ---- case notes ----
  add(
    "00_CASE.md",
    `${frontmatter([
      ["case_id", "SYN-DESK-001"],
      ["status", "active"],
      ["chain", "Solana"],
      ["evidence_standard", "falsifiable"],
      ["opened", "2026-11-02"],
      ["seed", seed],
    ])}\n# SYN-DESK-001\n\n## Subject\nA synthetic launch desk: ${LAUNCH_DESK.deskWallets} desk wallets around [[WAL-001]] (Hub H), ${LAUNCH_DESK.loaders} loaders and ${LAUNCH_DESK.cosignedWallets} co-signed wallets.\n\n## Scope\n${day(LAUNCH_DESK.start)} to ${day(LAUNCH_DESK.end)}.\n\n## Evidence states\nobserved, derived, hypothesis. Receipts are transaction signatures.\n\n## Primary rule\nNo claim without receipts; a missing receipt stays a visible gap.\n`,
  );
  const timeline = tokens
    .slice()
    .sort((a, b) => (a.created < b.created ? -1 : a.created > b.created ? 1 : 0))
    .map(
      (token) =>
        `## ${token.created.slice(0, 10)}\n- [[${token.creator}]] creates ${token.id} (${token.mint}). [desk_coins.json] [[${token.signature}]]`,
    );
  add(
    "01_TIMELINE.md",
    `# Timeline\n\nAll times are UTC. Sources are in brackets.\n\n${timeline.join("\n\n")}\n`,
  );
  add(
    "02_HYPOTHESES.md",
    "# Hypotheses\n\n## HYP-001: Common control of the desk\n### Evidence that would increase confidence\n- Shared fee payers across creators ([[OBS-001]]).\n### Evidence that would weaken confidence\n- [[OBS-010]].\n### Current state\nWeakened.\n\n## HYP-002: Service or tool infrastructure\n### Evidence that would increase confidence\n- Fee payers serving wallets outside the desk.\n### Evidence that would weaken confidence\n- Hub float loops ([[WAL-001]]).\n### The discriminating test\nA fee payer seen with an unrelated launch.\n",
  );
  add(
    "03_ANALYST_LOG.md",
    `# Analyst log\n\n${Array.from({ length: 12 }, (_, index) => `- ${iso(LAUNCH_DESK.end + index * 3600)}: reviewed [[OBS-${pad(index + 1, 3)}]].`).join("\n")}\n`,
  );

  // ---- agent runs ----
  // Runs of 25 to 75 calls. A propose tool produces a record; the others only read or work out.
  const tools = ["trace_funding", "case_entities", "chain_history", "propose_observation"];
  const results = [
    ...(["ok", "ok", "ok", "ok", "ok", "ok", "ok", "cached"] as const),
    ...(["error", "error", "timeout", "refused"] as const),
  ];
  const reasons = {
    error: "The RPC node answered 503.",
    timeout: "No answer within 30 s.",
    refused: "The run's budget of 200 RPC calls is spent.",
  };
  const runs: string[] = [];
  let runStart = LAUNCH_DESK.end;
  let run = 0;
  let callsLeft = 0;
  for (let index = 1; index <= LAUNCH_DESK.agentRuns; index++) {
    if (callsLeft === 0) {
      run++;
      callsLeft = intIn(random, 25, 75);
    }
    callsLeft--;
    runStart += intIn(random, 5, 600);
    const tool = pick(random, tools);
    const subject = pick(random, [...desk, ...loaders, ...cosigned]);
    const result = pick(random, results);
    const answered = result === "ok" || result === "cached";
    const proposes = tool === "propose_observation";
    const reads = tool === "chain_history" || tool === "trace_funding";
    const credits = reads && result === "ok" ? intIn(random, 1, 400) / 4 : 0;
    const producedIds = proposes && result === "ok" ? [pick(random, proposable)] : [];
    runs.push(
      JSON.stringify({
        id: `call-${pad(index, 4)}`,
        run: `run-${pad(run, 3)}`,
        tool,
        start: iso(runStart),
        end: iso(runStart + (result === "refused" ? 0 : intIn(random, 1, 240))),
        cost: { credits, usd: null },
        result,
        ...(!answered && { reason: reasons[result] }),
        receipts: reads && answered ? [`sha256:${await sha256Hex(`${seed}:call:${index}`)}`] : [],
        producedIds,
        request: JSON.stringify({ address: subject.address }),
        ...(answered && {
          response: JSON.stringify(
            proposes ? { proposed: producedIds } : { rows: intIn(random, 0, 50) },
          ),
        }),
      }),
    );
  }
  add("agent-runs.jsonl", `${runs.join("\n")}\n`);

  // ---- README and manifest ----
  add(
    "README.md",
    `# SYN-DESK-001\n\nSynthetic launch-desk case generated by \`pnpm fixtures:gen --seed ${seed}\`. Every address, signature, amount and name is random. Start at [[00_CASE]].\n`,
  );
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const manifest: string[] = [];
  for (const file of files) {
    if (file.path.startsWith("data/"))
      manifest.push(`${await sha256Hex(file.content)}  ${file.path}`);
  }
  files.push({ path: "data/raw/MANIFEST.sha256", content: `${manifest.join("\n")}\n` });
  return files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

// ---------------------------------------------------------------------------------------------
// Platform pieces, typed narrowly: the package has no Node or DOM types.

interface Platform {
  crypto: { subtle: { digest(algorithm: "SHA-256", data: Uint8Array): Promise<ArrayBuffer> } };
  TextEncoder: new () => { encode(text: string): Uint8Array };
}
const platform = globalThis as unknown as Platform;

export async function sha256Hex(text: string): Promise<string> {
  const digest = await platform.crypto.subtle.digest(
    "SHA-256",
    new platform.TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
