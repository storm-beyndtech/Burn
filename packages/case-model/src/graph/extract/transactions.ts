import { SolanaAddress, SolanaSignature } from "../../schema/chain";
import { type GraphEdgeOf, nodeId, type SourcePosition } from "../types";
import { at, type Extraction, emptyExtraction, shorten } from "./extraction";

/**
 * Transactions saved as files (ADR-031, BW-07-21): the node's own `getTransaction` answer, decoded
 * (`jsonParsed`), alone, in its `result`, or anywhere in a list or an object. What each one gives
 * is what the Rust adapter reads from the same answer (`crates/burn-chain-solana/src/parse.rs`), so
 * a table `burn fetch` wrote and the answer it came from can't disagree.
 */
type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const text = (value: unknown) => (typeof value === "string" ? value : undefined);
const isAddress = (value: unknown): value is string => SolanaAddress.safeParse(value).success;

/** Burn's own receipts: `transfers/` already holds what they say (ADR-042). */
const RECEIPTS = /(?:^|\/)receipts\/[0-9a-f]{64}(?:\.response)?\.json$/;

/** Whether a file can hold a saved transaction. Cheap enough for every JSON file. */
export function isTransactionFile(path: string, content: string): boolean {
  return (
    /\.jsonl?$/i.test(path) &&
    !RECEIPTS.test(path) &&
    content.includes('"preBalances"') &&
    content.includes('"transaction"')
  );
}

const isTransaction = (value: unknown): value is Fields =>
  isFields(value) &&
  isFields(value.meta) &&
  "preBalances" in value.meta &&
  value.transaction !== undefined;

/** Every transaction in a value, in the order written; nothing inside one is looked at again. */
function* transactionsIn(value: unknown): Generator<Fields> {
  const waiting = [value];
  while (waiting.length > 0) {
    const next = waiting.pop();
    if (isTransaction(next)) yield next;
    else if (typeof next === "object" && next !== null) {
      const inside = Array.isArray(next) ? next : Object.values(next);
      for (let at = inside.length - 1; at >= 0; at--) waiting.push(inside[at]);
    }
  }
}

/** An amount in base units: lamports as a JSON number, a token's as a string of digits. */
function unitsOf(value: unknown): bigint | undefined {
  // JSON.parse has already rounded a number past this.
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 0 ? BigInt(value) : undefined;
  }
  return typeof value === "string" && /^\d+$/.test(value) ? BigInt(value) : undefined;
}

interface TokenAccount {
  mint?: string | undefined;
  owner?: string | undefined;
  decimals?: number | undefined;
}

/** What each token account holds and who owns it, as this transaction's own balances say. */
function tokenAccounts(meta: Fields, keys: readonly string[]) {
  const accounts = new Map<string, TokenAccount>();
  for (const balance of [...list(meta.preTokenBalances), ...list(meta.postTokenBalances)]) {
    if (!isFields(balance)) continue;
    const account = keys[Number(balance.accountIndex)];
    if (account === undefined) continue;
    const amount = isFields(balance.uiTokenAmount) ? balance.uiTokenAmount : {};
    accounts.set(account, {
      mint: text(balance.mint),
      owner: text(balance.owner),
      decimals: typeof amount.decimals === "number" ? amount.decimals : undefined,
    });
  }
  return accounts;
}

interface Moved {
  from: unknown;
  to: unknown;
  asset: string;
  units: bigint | undefined;
  decimals: number | undefined;
}

/** The transfer an instruction states, or undefined when it states none. */
function movedBy(instruction: unknown, accounts: Map<string, TokenAccount>): Moved | undefined {
  if (!isFields(instruction) || !isFields(instruction.parsed)) return undefined;
  const { type, info } = instruction.parsed;
  if (!isFields(info)) return undefined;
  switch (`${instruction.program}:${type}`) {
    case "system:transfer":
    case "system:transferWithSeed":
    case "system:createAccount":
    case "system:createAccountWithSeed":
      return {
        from: info.source,
        to: String(type).startsWith("create") ? info.newAccount : info.destination,
        asset: "SOL",
        units: unitsOf(info.lamports),
        decimals: 9,
      };
    case "spl-token:transfer":
    case "spl-token:transferChecked":
    case "spl-token-2022:transfer":
    case "spl-token-2022:transferChecked": {
      const source = accounts.get(String(info.source));
      const destination = accounts.get(String(info.destination));
      const stated = isFields(info.tokenAmount) ? info.tokenAmount : undefined;
      const decimals = stated ? stated.decimals : (source?.decimals ?? destination?.decimals);
      return {
        from: source?.owner ?? info.source,
        to: destination?.owner ?? info.destination,
        asset: text(info.mint) ?? source?.mint ?? destination?.mint ?? "",
        units: unitsOf(stated ? stated.amount : info.amount),
        decimals: typeof decimals === "number" ? decimals : undefined,
      };
    }
    default:
      return undefined;
  }
}

/**
 * Each transaction is a `tx` node with its fee payer, its signers, and a `funds` edge for every
 * instruction that states a transfer, at that instruction's position (ADR-032). A failed one moved
 * nothing and is a problem, as in a table, and so is one the node left undecoded or an amount JSON
 * can't keep exact.
 */
export function extractTransactions(path: string, content: string): Extraction {
  const out = emptyExtraction();
  const wallets = new Set<string>();
  const seen = new Set<string>();

  /** `lines` is how many come before `written` in the file: a `.jsonl` file is read line by line. */
  const read = (written: string, lines: number) => {
    let value: unknown;
    try {
      value = JSON.parse(written.replace(/^\uFEFF/, " "));
    } catch {
      out.problems.push({ source: at(path, lines + 1), message: "not valid JSON" });
      return;
    }
    const starts = [0];
    for (let end = written.indexOf("\n"); end >= 0; end = written.indexOf("\n", end + 1)) {
      starts.push(end + 1);
    }
    /** A transaction is where its signature is written: JSON.parse doesn't say where a value stood. */
    const position = (signature: string | undefined) => {
      const offset = signature ? Math.max(0, written.indexOf(`"${signature}"`)) : 0;
      let low = 0;
      let high = starts.length - 1;
      while (low < high) {
        const middle = (low + high + 1) >> 1;
        if ((starts[middle] as number) <= offset) low = middle;
        else high = middle - 1;
      }
      return at(path, lines + low + 1, offset - (starts[low] as number) + 1);
    };
    for (const transaction of transactionsIn(value)) one(transaction, position);
  };

  const one = (
    transaction: Fields,
    position: (signature: string | undefined) => SourcePosition,
  ) => {
    const meta = transaction.meta as Fields;
    const body = isFields(transaction.transaction) ? transaction.transaction : {};
    const message = isFields(body.message) ? body.message : {};
    const signature = text(list(body.signatures)[0]);
    const source = position(signature);
    const problem = (message: string) => out.problems.push({ source, message });

    const accountKeys = list(message.accountKeys);
    if (accountKeys.length === 0 || !accountKeys.every(isFields)) {
      problem("saved transaction isn't decoded: ask the node for jsonParsed");
      return;
    }
    if (!signature || !SolanaSignature.safeParse(signature).success) {
      problem("saved transaction has no Solana signature");
      return;
    }
    if (meta.err !== null && meta.err !== undefined) {
      problem("failed transaction: no funds moved");
      return;
    }
    if (seen.has(signature)) return;
    seen.add(signature);

    const time =
      typeof transaction.blockTime === "number"
        ? new Date(transaction.blockTime * 1000).toISOString()
        : null;
    const tx = nodeId.tx("solana", signature);
    out.nodes.push({
      id: tx,
      kind: "tx",
      label: shorten(signature, 8),
      chain: "solana",
      signature,
      source,
    });
    const wallet = (address: string) => {
      const id = nodeId.wallet("solana", address);
      if (!wallets.has(address)) {
        wallets.add(address);
        out.nodes.push({
          id,
          kind: "wallet",
          label: shorten(address),
          chain: "solana",
          address,
          source,
        });
      }
      return id;
    };
    const said = {
      tx: signature,
      confidence: 1,
      tier: "observed",
      firstSeen: time,
      lastSeen: time,
      source,
    } as const;

    const keys = accountKeys.map((key) => String((key as Fields).pubkey));
    for (const [index, address] of keys.entries()) {
      if (!isAddress(address)) continue;
      // The first account pays the fee.
      if (index === 0) {
        const id = `pays-fee-for:${signature}:${address}`;
        out.edges.push({ id, kind: "pays-fee-for", from: wallet(address), to: tx, ...said });
      }
      if ((accountKeys[index] as Fields).signer === true) {
        const id = `signs:${signature}:${address}`;
        out.edges.push({ id, kind: "signs", from: wallet(address), to: tx, ...said });
      }
    }

    const accounts = tokenAccounts(meta, keys);
    const transfer = (instruction: unknown, place: string) => {
      const moved = movedBy(instruction, accounts);
      if (!moved) return;
      const { from, to, asset, units, decimals } = moved;
      if (!isAddress(from) || !isAddress(to)) {
        problem(`transfer at ${place} doesn't name both its accounts`);
      } else if (units === undefined) {
        problem(`transfer at ${place}: its amount isn't a whole number JSON keeps exact`);
      } else if (decimals === undefined || (asset !== "SOL" && !isAddress(asset))) {
        problem(`transfer at ${place}: the token or its decimals are unknown`);
      } else {
        const funds: GraphEdgeOf<"funds"> = {
          id: `funds:${path}:${signature}:${place}`,
          kind: "funds",
          from: wallet(from),
          to: wallet(to),
          amount: { chain: "solana", asset, units, decimals },
          position: place,
          ...said,
        };
        out.edges.push(funds);
      }
    };
    // Instruction i is at `i`, and the jth it ran inside at `i.j`.
    const inner = new Map<unknown, unknown[]>();
    for (const group of list(meta.innerInstructions)) {
      if (isFields(group)) inner.set(group.index, list(group.instructions));
    }
    for (const [i, instruction] of list(message.instructions).entries()) {
      transfer(instruction, `${i}`);
      for (const [j, run] of (inner.get(i) ?? []).entries()) transfer(run, `${i}.${j}`);
    }
  };

  if (/\.jsonl$/i.test(path)) {
    for (const [index, line] of content.split("\n").entries()) if (line.trim()) read(line, index);
  } else read(content, 0);
  return out;
}
