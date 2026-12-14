import { decimalToUnits, SolanaAddress, SolanaSignature } from "../../schema/chain";
import { Timestamp } from "../../schema/primitives";
import { type GraphEdge, nodeId } from "../types";
import { at, type Extraction, emptyExtraction, shorten } from "./extraction";

/**
 * The columns a transfer table can use, by role, most specific name first (ADR-031). Names are
 * compared lowercased, with runs of other characters as `_`, so a wallet-history export's
 * `Token Address` is `token_address`. A table needs a sender, a receiver and an amount: whole
 * `lamports`, decimal `sol`, or an export's `amount` with its `token`.
 */
const COLUMNS = {
  signature: ["signature"],
  from: ["from_address", "from", "source"],
  to: ["to_address", "to", "target"],
  lamports: ["lamports"],
  sol: ["sol"],
  amount: ["amount"],
  token: ["token"],
  mint: ["token_address"],
  time: ["block_time", "date_time", "datetime", "timestamp"],
  feePayer: ["fee_payer"],
  err: ["err"],
  kind: ["kind"],
} as const;
type Role = keyof typeof COLUMNS;

/**
 * Row kinds (a `kind` column) that move SOL from source to target: transfers, a closed wSOL
 * account paying out, returns, and funding legs named `<purpose>_fund`. `cosign` is co-signing.
 * Any other kind (`buy_1slot_after_create`) records something else and is reported, not read.
 */
const FUNDS_KINDS = new Set(["transfer", "sol_transfer", "wsol_close", "return"]);
const movesFunds = (kind: string) => FUNDS_KINDS.has(kind) || /^[a-z]+_fund$/.test(kind);
const COSIGN = "cosign";
/** Wrapped SOL: an export's SOL rows name it as the token. */
const WRAPPED_SOL = "So11111111111111111111111111111111111111112";

const columnName = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

/** Splits one CSV line (RFC 4180 quoting, no line breaks inside a field), with each cell's column. */
function cells(line: string): { value: string; column: number }[] {
  const out: { value: string; column: number }[] = [];
  let index = 0;
  while (index <= line.length) {
    const column = index + 1;
    if (line[index] === '"') {
      let value = "";
      index++;
      while (index < line.length) {
        if (line[index] === '"' && line[index + 1] === '"') {
          value += '"';
          index += 2;
        } else if (line[index] === '"') {
          index++;
          break;
        } else {
          value += line[index];
          index++;
        }
      }
      out.push({ value, column });
      index = line.indexOf(",", index) === -1 ? line.length + 1 : line.indexOf(",", index) + 1;
    } else {
      const comma = line.indexOf(",", index);
      const end = comma === -1 ? line.length : comma;
      out.push({ value: line.slice(index, end), column });
      index = end + 1;
    }
  }
  return out;
}

/** Where each role's column is in a header, or -1. */
function roles(header: string): Record<Role, number> {
  const names = cells(header.replace(/\r?\n$/, "")).map((cell) => columnName(cell.value));
  const found = {} as Record<Role, number>;
  for (const role of Object.keys(COLUMNS) as Role[]) {
    const name = COLUMNS[role].find((candidate) => names.includes(candidate));
    found[role] = name === undefined ? -1 : names.indexOf(name);
  }
  return found;
}

const readable = (columns: Record<Role, number>) =>
  columns.from >= 0 &&
  columns.to >= 0 &&
  (columns.lamports >= 0 ||
    columns.sol >= 0 ||
    (columns.amount >= 0 && (columns.token >= 0 || columns.mint >= 0)));

/** Whether a CSV header names a transfer table this extractor reads. */
export function isTransferTable(header: string): boolean {
  return readable(roles(header));
}

/** A row's time: ISO 8601 as written, or Unix seconds; anything else (a bare date) is undated. */
function timeOf(value: string | undefined): string | null {
  if (!value) return null;
  if (/^\d{9,11}$/.test(value)) return new Date(Number(value) * 1000).toISOString();
  return Timestamp.safeParse(value).success ? value : null;
}

/**
 * A table of transfer legs: one `funds` edge per row, in exact lamports, and one `signs-for` edge
 * per transaction where the fee payer isn't the wallet that sent (or per `cosign` row). Wallets
 * and transactions become nodes at the first row that names them. A row it can't read, a failed
 * transaction (`err`) and a token amount without its decimals are problems, never guesses.
 */
export function extractTransfers(
  path: string,
  content: string,
  options: {
    /**
     * The line number of the first row after the header, when `content` is a chunk of a bigger
     * table (the header followed by some of its rows). Positions then point into the whole file.
     */
    firstRowLine?: number;
  } = {},
): Extraction {
  const rowLine = (options.firstRowLine ?? 2) - 1;
  const out = emptyExtraction();
  const lines = content.split("\n").map((line) => (line.endsWith("\r") ? line.slice(0, -1) : line));
  const columns = roles(lines[0] ?? "");
  if (!readable(columns)) {
    out.problems.push({
      source: at(path, 1),
      message:
        "not a transfer table: needs a sender, a receiver, and lamports, sol or an amount with its token",
    });
    return out;
  }

  const wallets = new Set<string>();
  const bad = new Set<string>();
  const transactions = new Set<string>();
  const signers = new Set<string>();
  // Rows repeat a transaction's signature and time once per leg; check each distinct value once.
  const checked = new Map<string, boolean>();
  const once = (value: string, check: (value: string) => boolean) => {
    let ok = checked.get(value);
    if (ok === undefined) {
      ok = check(value);
      checked.set(value, ok);
    }
    return ok;
  };
  const isSignature = (value: string) => SolanaSignature.safeParse(value).success;
  const isAddress = (value: string) => {
    if (wallets.has(value)) return true;
    if (bad.has(value)) return false;
    const ok = SolanaAddress.safeParse(value).success;
    if (!ok) bad.add(value);
    return ok;
  };
  const wallet = (address: string, line: number, columnNumber: number) => {
    if (wallets.has(address)) return;
    wallets.add(address);
    out.nodes.push({
      id: nodeId.wallet("solana", address),
      kind: "wallet",
      label: shorten(address),
      chain: "solana",
      address,
      source: at(path, line, columnNumber),
    });
  };
  const signsFor = (
    signer: string,
    sender: string,
    tx: string | null,
    seen: string | null,
    key: string,
    position: { line: number; column: number },
  ) => {
    if (signers.has(key)) return;
    signers.add(key);
    out.edges.push({
      id: `signs-for:${key}`,
      kind: "signs-for",
      from: nodeId.wallet("solana", signer),
      to: nodeId.wallet("solana", sender),
      tx,
      confidence: 1,
      tier: "observed",
      firstSeen: seen,
      lastSeen: seen,
      source: at(path, position.line, position.column),
    });
  };

  for (let index = 1; index < lines.length; index++) {
    const raw = lines[index] ?? "";
    if (!raw.trim()) continue;
    const line = rowLine + index;
    const row = cells(raw);
    const cell = (role: Role) => (columns[role] < 0 ? undefined : row[columns[role]]);
    const source = cell("from");
    const target = cell("to");
    const amount = cell("lamports") ?? cell("sol") ?? cell("amount");
    const signature = cell("signature");
    if (!source || !target || !amount || (columns.signature >= 0 && !signature?.value)) {
      out.problems.push({ source: at(path, line), message: "row is missing a column" });
      continue;
    }
    const failed = cell("err")?.value.trim();
    if (failed && !/^(null|none)$/i.test(failed)) {
      out.problems.push({
        source: at(path, line, cell("err")?.column ?? 1),
        message: "failed transaction: no funds moved",
      });
      continue;
    }
    if (signature && !once(signature.value, isSignature)) {
      out.problems.push({
        source: at(path, line, signature.column),
        message: "not a Solana signature",
      });
      continue;
    }
    if (!isAddress(source.value) || !isAddress(target.value)) {
      out.problems.push({ source: at(path, line, source.column), message: "not a Solana address" });
      continue;
    }
    const kind = cell("kind")?.value.trim().toLowerCase();
    if (kind && kind !== COSIGN && !movesFunds(kind)) {
      out.problems.push({
        source: at(path, line, cell("kind")?.column ?? 1),
        message: `row kind not read: ${kind}`,
      });
      continue;
    }

    let units: bigint | undefined;
    if (kind === COSIGN) {
      // Co-signing moves nothing; the row has no amount to read.
    } else if (!amount.value.trim()) {
      out.problems.push({
        source: at(path, line, amount.column),
        message: "transfer amount is not stated",
      });
      continue;
    } else if (columns.lamports >= 0) {
      if (!/^(?:0|[1-9]\d*)$/.test(amount.value)) {
        out.problems.push({
          source: at(path, line, amount.column),
          message: "lamports must be a whole number",
        });
        continue;
      }
      units = BigInt(amount.value);
    } else {
      const token = cell("token")?.value.trim();
      const mint = cell("mint")?.value.trim();
      const sol =
        columns.sol >= 0 || token?.toUpperCase() === "SOL" || (!token && mint === WRAPPED_SOL);
      if (!sol) {
        out.problems.push({
          source: at(path, line, amount.column),
          message: "token transfer: the token's decimals are unknown",
        });
        continue;
      }
      units = decimalToUnits(amount.value, 9);
      if (units === undefined) {
        out.problems.push({
          source: at(path, line, amount.column),
          message: "amount does not convert to whole lamports",
        });
        continue;
      }
    }

    const seenAt = cell("time")?.value.trim();
    const seen = seenAt ? timeOf(seenAt) : null;
    const tx = signature?.value ?? null;
    if (tx && !transactions.has(tx)) {
      transactions.add(tx);
      out.nodes.push({
        id: nodeId.tx("solana", tx),
        kind: "tx",
        label: shorten(tx, 8),
        chain: "solana",
        signature: tx,
        source: at(path, line, signature?.column ?? 1),
      });
    }
    wallet(source.value, line, source.column);
    wallet(target.value, line, target.column);

    if (kind === COSIGN) {
      signsFor(
        source.value,
        target.value,
        tx,
        seen,
        `${tx ?? `${path}:${line}`}:${source.value}:${target.value}`,
        { line, column: source.column },
      );
      continue;
    }
    if (units === undefined) continue;
    out.edges.push({
      id: `funds:${path}:${line}`,
      kind: "funds",
      from: nodeId.wallet("solana", source.value),
      to: nodeId.wallet("solana", target.value),
      amount: { chain: "solana", asset: "SOL", units, decimals: 9 },
      tx,
      confidence: 1,
      tier: "observed",
      firstSeen: seen,
      lastSeen: seen,
      source: at(path, line, source.column),
    } satisfies GraphEdge);

    const fee = cell("feePayer");
    if (!fee?.value || fee.value === source.value || !tx) continue;
    if (!isAddress(fee.value)) {
      out.problems.push({
        source: at(path, line, fee.column),
        message: "fee payer is not a Solana address",
      });
      continue;
    }
    wallet(fee.value, line, fee.column);
    signsFor(fee.value, source.value, tx, seen, `${tx}:${fee.value}:${source.value}`, {
      line,
      column: fee.column,
    });
  }
  return out;
}
