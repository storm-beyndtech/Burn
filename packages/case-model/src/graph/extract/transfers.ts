import {
  type Chain,
  decimalToUnits,
  EvmAddress,
  type EvmChain,
  EvmTxHash,
  readChain,
  SolanaAddress,
  SolanaSignature,
  Ticker,
} from "../../schema/chain";
import { Timestamp } from "../../schema/primitives";
import { BridgeRecord, type GraphEdgeOf, nodeId, TransferEvent } from "../types";
import { at, type Extraction, emptyExtraction, shorten } from "./extraction";

/**
 * The columns a transfer table can use, by role, most specific name first (ADR-031). Names are
 * compared lowercased, with runs of other characters as `_`, so a wallet-history export's
 * `Token Address` is `token_address`. A table needs a sender, a receiver and an amount: whole
 * `lamports`, decimal `sol`, or an export's `amount` with its `token`. A row whose `chain` is an
 * EVM one has a `tx_hash`, whole `units` of its `asset`, and the asset's `decimals` (ADR-046).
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
  /** Days in the zone the column names. */
  dayWat: ["date_wat"],
  feePayer: ["fee_payer"],
  err: ["err"],
  kind: ["kind"],
  /** Where in the transaction (ADR-032): `<outer>` or `<outer>.<inner>`. */
  position: ["instruction", "position"],
  leg: ["leg"],
  network: ["network", "cluster"],
  chain: ["chain"],
  hash: ["tx_hash", "transaction_hash"],
  units: ["units"],
  decimals: ["decimals"],
  /** `ETH`, a token's contract, or its ticker when the source gives no contract. */
  asset: ["asset"],
  symbol: ["symbol"],
  /** What the source says a transfer was, and where its transaction stands (ADR-050). */
  event: ["event_kind"],
  block: ["block_number"],
  txIndex: ["transaction_index"],
  nonce: ["nonce"],
  /** What the bridge or swap service it went through recorded with it (ADR-051). */
  bridgeService: ["bridge_service"],
  bridgeSide: ["bridge_side"],
  bridgeId: ["bridge_id"],
  bridgeMemo: ["bridge_memo"],
  otherChain: ["other_chain"],
  otherTx: ["other_tx"],
  otherAddress: ["other_address"],
  otherAsset: ["other_asset"],
  otherAmount: ["other_amount"],
  otherTime: ["other_time"],
  otherId: ["other_id"],
  otherMemo: ["other_memo"],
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
/** An EVM row's kinds: money, or dust sent to put a lookalike address in front of someone. */
const DUST = "dust";
const EVM_KINDS = new Set(["", "transfer", DUST]);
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

const evmTable = (columns: Record<Role, number>) =>
  columns.chain >= 0 &&
  columns.hash >= 0 &&
  columns.units >= 0 &&
  columns.decimals >= 0 &&
  columns.asset >= 0;
const readable = (columns: Record<Role, number>) =>
  columns.from >= 0 &&
  columns.to >= 0 &&
  (evmTable(columns) ||
    columns.lamports >= 0 ||
    columns.sol >= 0 ||
    (columns.amount >= 0 && (columns.token >= 0 || columns.mint >= 0)));

/**
 * An EVM row's amount: whole base units with the asset's decimals, or, when the source has neither,
 * the figure it shows, kept as written and marked as that. Otherwise why it can't be read.
 */
function readFigure(units: string, decimals: string, shown: { value: string } | undefined) {
  if (!units && !decimals) {
    const written = shown?.value.trim() ?? "";
    const places = /^\d+(?:\.(\d{1,30}))?$/.exec(written)?.[1]?.length ?? 0;
    const read = decimalToUnits(written, places);
    if (read === undefined) return "transfer amount is not stated";
    return { units: read, decimals: places, displayed: true as const };
  }
  if (!/^(?:0|[1-9]\d*)$/.test(units)) return "units must be a whole number of base units";
  if (!/^\d{1,2}$/.test(decimals) || Number(decimals) > 30)
    return "the asset's decimals are not stated";
  return { units: BigInt(units), decimals: Number(decimals) };
}

/** Whether a CSV header names a transfer table this extractor reads. */
export function isTransferTable(header: string): boolean {
  return readable(roles(header));
}

/** When something was seen: the first and last moment it can have been. */
export interface Seen {
  firstSeen: string | null;
  lastSeen: string | null;
}

/**
 * When a row was seen: ISO 8601 as written, or Unix seconds. A whole day (`2026-09-13`) is known no
 * closer than that. Cases are written in WAT or UTC and a bare day doesn't say which, so it was seen
 * from the day's first moment in WAT to its last in UTC (ADR-031, amendment 11), or to its last in
 * WAT when the column says WAT. Anything else is undated.
 */
export function seenOf(value: string | undefined, zone?: "WAT"): Seen {
  if (!value) return { firstSeen: null, lastSeen: null };
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const day = new Date(`${value}T00:00:00Z`);
    if (!Number.isNaN(day.getTime()) && day.toISOString().startsWith(value))
      return {
        firstSeen: `${value}T00:00:00+01:00`,
        lastSeen: `${value}T23:59:59.999${zone ? "+01:00" : "Z"}`,
      };
  }
  const time = /^\d{9,11}$/.test(value) ? new Date(Number(value) * 1000).toISOString() : value;
  const seen = Timestamp.safeParse(time).success ? time : null;
  return { firstSeen: seen, lastSeen: seen };
}

/**
 * A table of transfer legs: one `funds` edge per row, in exact lamports; one `pays-fee-for` edge
 * from each transaction's fee payer to the transaction, even when the payer sent; and one
 * `cosigns` edge per `cosign` row. Wallets and transactions become nodes at the first row that
 * names them. A row it can't read, a failed transaction (`err`), a token amount without its
 * decimals and a fee payer with no transaction are problems, never guesses.
 *
 * Rows on an EVM chain are read by that chain's rules (ADR-046): 0x keys kept lowercase, whole base
 * units, and the same address on two chains as two wallets.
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
        "not a transfer table: needs a sender, a receiver, and lamports, sol, an amount with its token, or a chain with units",
    });
    return out;
  }

  const wallets = new Set<string>();
  const bad = new Set<string>();
  const transactions = new Set<string>();
  const played = new Set<string>();
  /** Each transaction's fee payer: a transaction has one. */
  const payers = new Map<string, string>();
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
  const firstTime = (key: string) => {
    if (played.has(key)) return false;
    played.add(key);
    return true;
  };

  type Cell = { value: string; column: number };
  type CellOf = (role: Role) => Cell | undefined;
  type Funds = GraphEdgeOf<"funds">;
  /** Where in the transaction, when the table says: what makes two identical legs two transfers. */
  const readPosition = (funds: Funds, line: number, cell: CellOf) => {
    const position = cell("position");
    const written = position?.value.trim();
    if (!position || !written) return;
    const leg = cell("leg")?.value.trim() ?? "";
    if (!/^\d+(\.\d+)?$/.test(written) || (leg && !/^\d+$/.test(leg))) {
      out.problems.push({
        source: at(path, line, position.column),
        message: "instruction position is not <outer> or <outer>.<inner> (and a whole-number leg)",
      });
    } else funds.position = leg ? `${written}#${leg}` : written;
  };

  /** What the table adds to an EVM transfer. A cell it can't read is a problem; the money still moved. */
  const readContext = (funds: Funds, line: number, cell: CellOf) => {
    const problem = (where: Cell | undefined, message: string) =>
      out.problems.push({ source: at(path, line, where?.column ?? 1), message });
    const event = cell("event")?.value.trim();
    if (event) {
      const known = TransferEvent.safeParse(event);
      if (known.success) funds.event = known.data;
      else problem(cell("event"), `event kind not read: ${event}`);
    }
    for (const role of ["block", "txIndex", "nonce"] as const) {
      const written = cell(role)?.value.trim();
      if (!written) continue;
      const value = Number(written);
      if (/^\d+$/.test(written) && Number.isSafeInteger(value)) funds[role] = value;
      else problem(cell(role), `${COLUMNS[role][0]} must be a whole number`);
    }
  };

  /** What a bridge recorded with a transfer, on any chain. One it can't read is a problem, as above. */
  const readBridge = (funds: Funds, line: number, cell: CellOf) => {
    const stated = (roles: Record<string, Role>) =>
      Object.fromEntries(
        Object.entries(roles).flatMap(([field, role]) => {
          const value = cell(role)?.value.trim();
          return value ? [[field, value]] : [];
        }),
      );
    const own = stated({
      service: "bridgeService",
      side: "bridgeSide",
      id: "bridgeId",
      memo: "bridgeMemo",
    });
    const other = stated({
      chain: "otherChain",
      tx: "otherTx",
      address: "otherAddress",
      asset: "otherAsset",
      amount: "otherAmount",
      time: "otherTime",
      id: "otherId",
      memo: "otherMemo",
    });
    const far = Object.keys(other).length > 0;
    if (Object.keys(own).length === 0 && !far) return;
    const read = BridgeRecord.safeParse({ ...own, ...(far && { other }) });
    if (read.success) funds.bridge = read.data;
    else
      out.problems.push({
        source: at(path, line, cell("bridgeService")?.column ?? 1),
        message: `bridge record not read: ${read.error.issues[0]?.path.join(".")} ${read.error.issues[0]?.message}`,
      });
  };

  const onEvm = new Set<string>();
  /** A row on an EVM chain (ADR-046). */
  const readEvm = (chain: EvmChain, line: number, cell: CellOf) => {
    const problem = (where: Cell | undefined, message: string) =>
      out.problems.push({ source: at(path, line, where?.column ?? 1), message });
    const [source, target, asset] = [cell("from"), cell("to"), cell("asset")];
    const [units, decimals, hash] = [cell("units"), cell("decimals"), cell("hash")];
    if (!source || !target || !asset || !units || !decimals || !hash)
      return problem(undefined, "row is missing a column");
    const failed = cell("err");
    if (failed?.value.trim() && !/^(null|none)$/i.test(failed.value.trim()))
      return problem(failed, "failed transaction: no funds moved");
    const kind = cell("kind")?.value.trim().toLowerCase() ?? "";
    if (!EVM_KINDS.has(kind)) return problem(cell("kind"), `row kind not read: ${kind}`);
    const from = EvmAddress.safeParse(source.value.trim());
    if (!from.success) return problem(source, "not an EVM address");
    const to = EvmAddress.safeParse(target.value.trim());
    if (!to.success) return problem(target, "not an EVM address");
    // A blank one is a transfer the case only reports, as on Solana.
    const written = hash.value.trim();
    const tx = written ? EvmTxHash.safeParse(written) : null;
    if (tx && !tx.success) return problem(hash, "not an EVM transaction hash");
    const figure = readFigure(units.value.trim(), decimals.value.trim(), cell("amount"));
    if (typeof figure === "string") return problem(units, figure);
    const contract = EvmAddress.safeParse(asset.value.trim());
    const ticker = Ticker.safeParse(asset.value.trim());
    if (!contract.success && !ticker.success)
      return problem(asset, "asset is not a contract or a ticker");
    const symbol = Ticker.safeParse(cell("symbol")?.value.trim());

    const time = cell("time")?.value.trim();
    const txId = tx?.data ?? null;
    const node = (id: string, make: () => Extraction["nodes"][number]) => {
      if (onEvm.has(id)) return;
      onEvm.add(id);
      out.nodes.push(make());
    };
    if (txId) {
      const id = nodeId.tx(chain, txId);
      node(id, () => ({
        id,
        kind: "tx",
        label: shorten(txId, 8),
        chain,
        signature: txId,
        source: at(path, line, hash.column),
      }));
    }
    const wallet = (address: string, column: number) => {
      const id = nodeId.wallet(chain, address);
      node(id, () => ({
        id,
        kind: "wallet",
        label: shorten(address, 5),
        chain,
        address,
        source: at(path, line, column),
      }));
      return id;
    };
    const funds: Funds = {
      id: `funds:${path}:${line}`,
      kind: "funds",
      from: wallet(from.data, source.column),
      to: wallet(to.data, target.column),
      amount: {
        chain,
        asset: contract.success ? contract.data : asset.value.trim(),
        ...figure,
        ...(symbol.success && { symbol: symbol.data }),
      },
      tx: txId,
      confidence: 1,
      tier: "observed",
      ...seenOf(time),
      source: at(path, line, source.column),
    };
    if (kind === DUST) funds.dust = true;
    readPosition(funds, line, cell);
    readContext(funds, line, cell);
    readBridge(funds, line, cell);
    out.edges.push(funds);
  };

  for (let index = 1; index < lines.length; index++) {
    const raw = lines[index] ?? "";
    if (!raw.trim()) continue;
    const line = rowLine + index;
    const row = cells(raw);
    const cell: CellOf = (role) => (columns[role] < 0 ? undefined : row[columns[role]]);
    // A row that names no chain is Solana's, as every table was before a case could hold another.
    const named = cell("chain");
    const chain: Chain | undefined = named?.value.trim() ? readChain(named.value) : "solana";
    if (chain === undefined) {
      out.problems.push({
        source: at(path, line, named?.column ?? 1),
        message: `chain not read: ${named?.value.trim()}`,
      });
      continue;
    }
    if (chain !== "solana") {
      readEvm(chain, line, cell);
      continue;
    }
    const source = cell("from");
    const target = cell("to");
    const amount = cell("lamports") ?? cell("sol") ?? cell("amount");
    const signature = cell("signature");
    if (!source || !target || !amount || (columns.signature >= 0 && !signature)) {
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
    // A blank one is a transfer the case only reports (ADR-031, amendment 12).
    if (signature?.value.trim() && !once(signature.value, isSignature)) {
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

    const time = cell("time")?.value.trim();
    const seen = time ? seenOf(time) : seenOf(cell("dayWat")?.value.trim(), "WAT");
    const tx = signature?.value.trim() || null;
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
      const key = `cosigns:${tx ?? `${path}:${line}`}:${source.value}:${target.value}`;
      if (firstTime(key))
        out.edges.push({
          id: key,
          kind: "cosigns",
          from: nodeId.wallet("solana", source.value),
          to: nodeId.wallet("solana", target.value),
          tx,
          confidence: 1,
          tier: "observed",
          ...seen,
          source: at(path, line, source.column),
        });
      continue;
    }
    if (units === undefined) continue;
    const funds: Funds = {
      id: `funds:${path}:${line}`,
      kind: "funds",
      from: nodeId.wallet("solana", source.value),
      to: nodeId.wallet("solana", target.value),
      amount: { chain: "solana", asset: "SOL", units, decimals: 9 },
      tx,
      confidence: 1,
      tier: "observed",
      ...seen,
      source: at(path, line, source.column),
    };
    readPosition(funds, line, cell);
    const network = cell("network")?.value.trim();
    if (network) funds.network = network;
    readBridge(funds, line, cell);
    out.edges.push(funds);

    const fee = cell("feePayer");
    if (!fee?.value) continue;
    if (!tx) {
      out.problems.push({
        source: at(path, line, fee.column),
        message: "fee payer with no transaction to pay for",
      });
      continue;
    }
    if (!isAddress(fee.value)) {
      out.problems.push({
        source: at(path, line, fee.column),
        message: "fee payer is not a Solana address",
      });
      continue;
    }
    const payer = payers.get(tx);
    if (payer !== undefined && payer !== fee.value) {
      out.problems.push({
        source: at(path, line, fee.column),
        message: "transaction already has another fee payer",
      });
      continue;
    }
    payers.set(tx, fee.value);
    wallet(fee.value, line, fee.column);
    const key = `pays-fee-for:${tx}:${fee.value}`;
    if (firstTime(key))
      out.edges.push({
        id: key,
        kind: "pays-fee-for",
        from: nodeId.wallet("solana", fee.value),
        to: nodeId.tx("solana", tx),
        tx,
        confidence: 1,
        tier: "observed",
        ...seen,
        source: at(path, line, fee.column),
      });
  }
  return out;
}
