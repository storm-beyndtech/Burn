import { SolanaAddress, SolanaSignature } from "../../schema/chain";
import { type GraphEdgeOf, nodeId } from "../types";
import { at, type Extraction, emptyExtraction, shorten } from "./extraction";
import { timeOf } from "./transfers";

/**
 * Launch lists (ADR-045): a JSON list, at any depth of the file, whose items name a `mint` and who
 * created it. `creator_or_fee_payer` is a scan that couldn't tell the two apart, and stays marked.
 */
const CREATORS = [
  ["creator", "creator"],
  ["creator_or_fee_payer", "creator-or-fee-payer"],
] as const;
const TIMES = ["created", "block_time"] as const;

/** A string or number in the file, and the offset it starts at. */
interface Value {
  text: string;
  offset: number;
}
interface Item {
  offset: number;
  fields: Map<string, Value>;
}

const creatorOf = (item: Item) => {
  for (const [field, role] of CREATORS) {
    const value = item.fields.get(field);
    if (value) return { value, role };
  }
  return undefined;
};

/** Cheap enough for every JSON file: only one that names both fields is parsed. */
const mayListLaunches = (content: string) =>
  content.includes('"mint"') && CREATORS.some(([field]) => content.includes(`"${field}"`));

/** Whether a JSON file can hold a launch list. */
export function isLaunchFile(path: string, content: string): boolean {
  return /\.json$/i.test(path) && mayListLaunches(content);
}

const TOKEN = /"[^"\\]*(?:\\.[^"\\]*)*"|[{}[\],:]|[^\s{}[\],:"]+/g;

/**
 * The lists of valid JSON that hold a launch, with where each value stands: `JSON.parse` doesn't
 * say, and every node and edge needs its line and column.
 */
function launchLists(content: string): Item[][] {
  type Frame = { items: Item[] } | { item: Item; key: string | undefined };
  const lists: Item[][] = [];
  const stack: Frame[] = [];
  for (const match of content.matchAll(TOKEN)) {
    const token = match[0];
    const offset = match.index;
    const top = stack[stack.length - 1];
    if (token === "[") stack.push({ items: [] });
    else if (token === "{") stack.push({ item: { offset, fields: new Map() }, key: undefined });
    else if (token === "]" || token === "}") {
      stack.pop();
      const parent = stack[stack.length - 1];
      if (parent && "item" in parent) parent.key = undefined;
      if (!top) continue;
      if ("items" in top) {
        if (top.items.some((item) => item.fields.has("mint") && creatorOf(item)))
          lists.push(top.items);
      } else if (parent && "items" in parent) parent.items.push(top.item);
    } else if (token !== "," && token !== ":" && top && "item" in top) {
      const quoted = token.startsWith('"');
      if (top.key === undefined) top.key = JSON.parse(token) as string;
      else {
        const text = quoted ? (JSON.parse(token) as string).trim() : token;
        // null, true and false say nothing here, and neither does a blank.
        if (text && (quoted || /^[-\d]/.test(token)))
          top.item.fields.set(top.key, { text, offset });
        top.key = undefined;
      }
    }
  }
  return lists;
}

/** A record id a creator can be given as (`WAL-005`), with or without `[[ ]]`. */
const recordId = (text: string) => {
  const name = text.replace(/^\[\[([^\]|]+)(?:\|[^\]]*)?\]\]$/, "$1");
  return name.length < 32 && /^[A-Za-z][\w.-]*\d$/.test(name) ? name : undefined;
};

/**
 * Each launch is a `token` node and one `launches` edge from the wallet that created it, observed,
 * at the time and in the transaction the list gives. A list with no launch time leaves the launch
 * undated: another time in the row (a first funding) is never used for it. An item it can't read
 * is a problem, never a guess.
 */
export function extractLaunches(path: string, content: string): Extraction {
  const out = emptyExtraction();
  // Same length, so offsets still point into the file.
  const text = content.charCodeAt(0) === 0xfeff ? ` ${content.slice(1)}` : content;
  try {
    JSON.parse(text);
  } catch {
    out.problems.push({ source: at(path, 1), message: "launch list is not valid JSON" });
    return out;
  }

  const starts = [0];
  for (let index = text.indexOf("\n"); index >= 0; index = text.indexOf("\n", index + 1))
    starts.push(index + 1);
  const position = (offset: number) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if ((starts[middle] as number) <= offset) low = middle;
      else high = middle - 1;
    }
    return at(path, low + 1, offset - (starts[low] as number) + 1);
  };

  const seen = new Set<string>();
  /** Each token's creator in this file: a token launches once. */
  const launched = new Map<string, string>();
  for (const item of launchLists(text).flat()) {
    const problem = (offset: number, message: string) =>
      out.problems.push({ source: position(offset), message });
    const mint = item.fields.get("mint");
    const creator = creatorOf(item);
    if (!mint || !creator) {
      problem(item.offset, `launch names no ${mint ? "creator" : "mint"}`);
      continue;
    }
    if (!SolanaAddress.safeParse(mint.text).success) {
      problem(mint.offset, "mint is not a Solana address");
      continue;
    }
    const isAddress = SolanaAddress.safeParse(creator.value.text).success;
    const record = isAddress ? undefined : recordId(creator.value.text);
    if (!isAddress && !record) {
      problem(creator.value.offset, "creator is not a Solana address or a record id");
      continue;
    }
    const signature = item.fields.get("signature");
    if (signature && !SolanaSignature.safeParse(signature.text).success) {
      problem(signature.offset, "not a Solana signature");
      continue;
    }
    const from = record ? nodeId.unresolved(record) : nodeId.wallet("solana", creator.value.text);
    const known = launched.get(mint.text);
    if (known !== undefined) {
      if (known !== from)
        problem(creator.value.offset, "a second creator for a token this file already lists");
      continue;
    }
    launched.set(mint.text, from);

    const token = nodeId.token("solana", mint.text);
    out.nodes.push({
      id: token,
      kind: "token",
      label: item.fields.get("id")?.text ?? shorten(mint.text),
      chain: "solana",
      address: mint.text,
      source: position(mint.offset),
    });
    if (isAddress && !seen.has(from)) {
      seen.add(from);
      out.nodes.push({
        id: from,
        kind: "wallet",
        label: shorten(creator.value.text),
        chain: "solana",
        address: creator.value.text,
        source: position(creator.value.offset),
      });
    }
    if (signature && !seen.has(signature.text)) {
      seen.add(signature.text);
      out.nodes.push({
        id: nodeId.tx("solana", signature.text),
        kind: "tx",
        label: shorten(signature.text, 8),
        chain: "solana",
        signature: signature.text,
        source: position(signature.offset),
      });
    }
    const written = TIMES.map((field) => item.fields.get(field)).find(Boolean);
    const time = timeOf(written?.text);
    out.edges.push({
      id: `launches:${path}:${mint.text}`,
      kind: "launches",
      from,
      to: token,
      role: creator.role,
      tx: signature?.text ?? null,
      confidence: 1,
      tier: "observed",
      firstSeen: time,
      lastSeen: time,
      source: position(creator.value.offset),
    } satisfies GraphEdgeOf<"launches">);
  }
  return out;
}
