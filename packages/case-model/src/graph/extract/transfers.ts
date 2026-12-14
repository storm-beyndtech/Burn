import { SolanaAddress, SolanaSignature } from "../../schema/chain";
import { Timestamp } from "../../schema/primitives";
import { nodeId } from "../types";
import { at, type Extraction, emptyExtraction, shorten } from "./extraction";

/** The columns a transfer table needs; `slot`, `block_time` and `fee_payer` are read when present. */
const REQUIRED = ["signature", "source", "target", "lamports"] as const;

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

/** Whether a CSV header names a transfer table this extractor reads. */
export function isTransferTable(header: string): boolean {
  const names = cells(header).map((cell) => cell.value.trim());
  return REQUIRED.every((name) => names.includes(name));
}

/**
 * A table of transfer legs: one `funds` edge per row, in lamports, and one `signs-for` edge per
 * transaction where the fee payer isn't the wallet that sent. Wallets and transactions become
 * nodes at the first row that names them. A row it can't read is a problem, not a guess.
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
  const names = cells(lines[0] ?? "").map((cell) => cell.value.trim());
  const column = (name: string) => names.indexOf(name);
  const [sig, from, to, units] = REQUIRED.map(column);
  const time = column("block_time");
  const payer = column("fee_payer");
  if ([sig, from, to, units].some((index) => index === undefined || index < 0)) {
    out.problems.push({
      source: at(path, 1),
      message: `not a transfer table: needs ${REQUIRED.join(", ")}`,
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
  const isTimestamp = (value: string) => Timestamp.safeParse(value).success;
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

  for (let index = 1; index < lines.length; index++) {
    const raw = lines[index] ?? "";
    if (!raw.trim()) continue;
    const line = rowLine + index;
    const row = cells(raw);
    const cell = (at_: number | undefined) => (at_ === undefined || at_ < 0 ? undefined : row[at_]);
    const signature = cell(sig);
    const source = cell(from);
    const target = cell(to);
    const amount = cell(units);
    if (!signature || !source || !target || !amount) {
      out.problems.push({ source: at(path, line), message: "row is missing a column" });
      continue;
    }
    if (!once(signature.value, isSignature)) {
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
    if (!/^(?:0|[1-9]\d*)$/.test(amount.value)) {
      out.problems.push({
        source: at(path, line, amount.column),
        message: "lamports must be a whole number",
      });
      continue;
    }
    const seenAt = cell(time)?.value;
    const seen = seenAt && once(seenAt, isTimestamp) ? seenAt : null;
    const tx = nodeId.tx("solana", signature.value);
    if (!transactions.has(signature.value)) {
      transactions.add(signature.value);
      out.nodes.push({
        id: tx,
        kind: "tx",
        label: shorten(signature.value, 8),
        chain: "solana",
        signature: signature.value,
        source: at(path, line, signature.column),
      });
    }
    wallet(source.value, line, source.column);
    wallet(target.value, line, target.column);
    out.edges.push({
      id: `funds:${path}:${line}`,
      kind: "funds",
      from: nodeId.wallet("solana", source.value),
      to: nodeId.wallet("solana", target.value),
      amount: { chain: "solana", asset: "SOL", units: BigInt(amount.value), decimals: 9 },
      tx: signature.value,
      confidence: 1,
      tier: "observed",
      firstSeen: seen,
      lastSeen: seen,
      source: at(path, line, source.column),
    });

    const fee = cell(payer);
    if (!fee || fee.value === source.value || !fee.value) continue;
    if (!isAddress(fee.value)) {
      out.problems.push({
        source: at(path, line, fee.column),
        message: "fee payer is not a Solana address",
      });
      continue;
    }
    const key = `${signature.value}:${fee.value}:${source.value}`;
    if (signers.has(key)) continue;
    signers.add(key);
    wallet(fee.value, line, fee.column);
    out.edges.push({
      id: `signs-for:${key}`,
      kind: "signs-for",
      from: nodeId.wallet("solana", fee.value),
      to: nodeId.wallet("solana", source.value),
      tx: signature.value,
      confidence: 1,
      tier: "observed",
      firstSeen: seen,
      lastSeen: seen,
      source: at(path, line, fee.column),
    });
  }
  return out;
}
