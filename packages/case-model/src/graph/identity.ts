import type { z } from "zod";
import type { ChainEdge, FundsEdge, SourcePosition } from "./types";

/**
 * Transfer identity (ADR-032, BW-05-13). The full build and the incremental index both settle a
 * transaction's chain edges here, so they can't disagree.
 *
 * A funds edge is one transfer. Which transfer it is:
 *
 * - **Exact:** a row that states its instruction position (`instruction`, `<outer>` or
 *   `<outer>.<inner>`, and optionally a `leg`) is that position's transfer. Two identical legs
 *   have two positions, so they stay two transfers. Every file stating the position is a
 *   sighting of it. The same position with different values is a `conflict`: each value is kept,
 *   none wins.
 * - **By value:** a row with no position, beside exact transfers of the same value, is attached
 *   only when exactly one matches. When several do, it's an ambiguous sighting of each, and it
 *   never makes a transfer of its own.
 * - **Fallback (ADR-031):** with no position anywhere, identical rows are matched by value and
 *   by occurrence (the nth copy in one file is the nth copy in another). When files disagree on
 *   how many copies there are, every copy is `uncertain`: Burn can't tell how many transfers
 *   there were.
 *
 * Chains and networks are never merged: the same signature on two of them is two transactions. The kept
 * edge is the first sighting in file order, for navigation only; deleting that file changes the
 * edge's local id, never its `transfer`.
 */

type Funds = z.infer<typeof FundsEdge>;
export type Sighting = SourcePosition & { match: "exact" | "value" | "ambiguous" };
export type TransferIdentity = "exact" | "matched" | "uncertain" | "conflict";

/** What the index adds to a kept funds edge. */
export interface TransferFields {
  transfer: string;
  identity: TransferIdentity;
  sightings: Sighting[];
}

/** One chain edge of a transaction, with its ends as the index resolved them. */
export interface Member {
  id: string;
  edge: ChainEdge;
  from: string;
  to: string;
}

export interface Settled {
  kept: boolean;
  fields?: TransferFields;
}

const sighting = (edge: ChainEdge, match: Sighting["match"]): Sighting => ({
  file: edge.source.file,
  line: edge.source.line,
  column: edge.source.column,
  match,
});

/** A member the graph keeps with nothing added, and one it drops: shared, never changed. */
const KEPT: Settled = Object.freeze({ kept: true });
const DROPPED: Settled = Object.freeze({ kept: false });

/**
 * Settles one transaction's edges of one kind, given in file order (file, then position in the
 * file). Writes, for every member, whether the graph keeps it and what a kept funds edge adds, to
 * `out` (a new map by default), and returns it. A full build settles every transaction, so the
 * common shapes (one member, one network) take no maps of their own.
 */
export function settleGroup(
  members: readonly Member[],
  out: Map<string, Settled> = new Map(),
): Map<string, Settled> {
  const [first] = members;
  if (!first) return out;
  if (first.edge.kind !== "funds") {
    if (members.length === 1) {
      out.set(first.id, KEPT);
      return out;
    }
    // Roles: the same role read from two files is kept from the first; one file's are its own.
    const winners = new Map<string, string>();
    for (const member of members) {
      const key = `${member.from}|${member.to}`;
      const winner = winners.get(key) ?? member.edge.source.file;
      winners.set(key, winner);
      out.set(member.id, winner === member.edge.source.file ? KEPT : DROPPED);
    }
    return out;
  }
  const network = networkOf(first.edge as Funds);
  if (members.length === 1) {
    settleOne(network, first, out);
    return out;
  }
  let mixed = false;
  for (const member of members) if (networkOf(member.edge as Funds) !== network) mixed = true;
  if (!mixed) {
    settleFunds(network, members, out);
    return out;
  }
  const byNetwork = new Map<string, Member[]>();
  for (const member of members) push(byNetwork, networkOf(member.edge as Funds), member);
  for (const [each, list] of byNetwork) settleFunds(each, list, out);
  return out;
}

/** Appends to a map's list, making the list on first use. */
function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

const valueKey = (member: Member) => {
  const { amount } = member.edge as Funds;
  return `${member.from}|${member.to}|${amount.asset}|${amount.units}`;
};

/** Where a transfer ran: its chain, and the network its source states or `unknown`. */
const networkOf = ({ amount, network }: Funds) => `${amount.chain}:${network ?? "unknown"}`;

const SMALL_GROUP = 16;

/** Whether two members have the same value key, without writing either out. */
function sameValue(a: Member, b: Member) {
  const left = (a.edge as Funds).amount;
  const right = (b.edge as Funds).amount;
  return (
    left.units === right.units && left.asset === right.asset && a.from === b.from && a.to === b.to
  );
}

/** A transaction with one funds edge: its own transfer, exact when it states its position. */
function settleOne(network: string, member: Member, out: Map<string, Settled>) {
  const funds = member.edge as Funds;
  const tx = funds.tx ?? "";
  const prefix = `${network}:${tx}`;
  const exact = funds.position !== undefined && tx !== "";
  out.set(member.id, {
    kept: true,
    fields: exact
      ? {
          transfer: `${prefix}:${funds.position}`,
          identity: "exact",
          sightings: [sighting(member.edge, "exact")],
        }
      : {
          transfer: `${prefix}:~${valueKey(member)}:0`,
          identity: "matched",
          sightings: [sighting(member.edge, "value")],
        },
  });
}

/**
 * One file's rows and no positions (most transactions): every row is its own transfer, the nth
 * copy of a value being copy n. The general path below gives the same, through maps it needn't.
 */
function settleOneFile(prefix: string, members: readonly Member[], out: Map<string, Settled>) {
  // Small groups count earlier copies field by field, which is cheaper than hashing value keys.
  const copies = members.length > SMALL_GROUP ? new Map<string, number>() : undefined;
  for (let i = 0; i < members.length; i++) {
    const member = members[i] as Member;
    const value = valueKey(member);
    let copy = 0;
    if (copies) {
      copy = copies.get(value) ?? 0;
      copies.set(value, copy + 1);
    } else for (let j = 0; j < i; j++) if (sameValue(members[j] as Member, member)) copy++;
    out.set(member.id, {
      kept: true,
      fields: {
        transfer: `${prefix}:~${value}:${copy}`,
        identity: "matched",
        sightings: [sighting(member.edge, "value")],
      },
    });
  }
}

function settleFunds(network: string, members: readonly Member[], out: Map<string, Settled>) {
  const tx = (members[0]?.edge as Funds | undefined)?.tx ?? "";
  const prefix = `${network}:${tx}`;
  const file = members[0]?.edge.source.file;
  let simple = true;
  for (const member of members) {
    if (member.edge.source.file !== file || ((member.edge as Funds).position !== undefined && tx)) {
      simple = false;
      break;
    }
  }
  if (simple) {
    settleOneFile(prefix, members, out);
    return;
  }
  const values = members.map(valueKey);
  /** Exact transfers by value, for rows with no position to attach to. */
  const exactByValue = new Map<string, TransferFields[]>();

  // Exact: by position, then by value within it.
  const positions = new Map<string, number[]>();
  const loose: number[] = [];
  members.forEach((member, i) => {
    const position = (member.edge as Funds).position;
    if (position !== undefined && tx) push(positions, position, i);
    else loose.push(i);
  });
  for (const [position, list] of positions) {
    const byValue = new Map<string, number[]>();
    for (const i of list) push(byValue, values[i] as string, i);
    const identity: TransferIdentity = byValue.size > 1 ? "conflict" : "exact";
    for (const [value, same] of byValue) {
      const fields: TransferFields = {
        transfer: `${prefix}:${position}`,
        identity,
        sightings: same.map((i) => sighting((members[i] as Member).edge, "exact")),
      };
      for (const [index, i] of same.entries())
        out.set((members[i] as Member).id, index === 0 ? { kept: true, fields } : DROPPED);
      push(exactByValue, value, fields);
    }
  }

  // Rows with no position: attach to exact transfers when there are any of that value.
  const fallback = new Map<string, number[]>();
  for (const i of loose) {
    const member = members[i] as Member;
    const value = values[i] as string;
    const candidates = exactByValue.get(value);
    if (!candidates) {
      push(fallback, value, i);
      continue;
    }
    const match = candidates.length === 1 ? "value" : "ambiguous";
    for (const fields of candidates) fields.sightings.push(sighting(member.edge, match));
    out.set(member.id, DROPPED);
  }

  // The fallback: the nth copy in one file is the nth copy in another.
  for (const [value, list] of fallback) {
    const perFile = new Map<string, Member[]>();
    for (const i of list) {
      const member = members[i] as Member;
      push(perFile, member.edge.source.file, member);
    }
    let fewest = Number.POSITIVE_INFINITY;
    let most = 0;
    for (const copies of perFile.values()) {
      fewest = Math.min(fewest, copies.length);
      most = Math.max(most, copies.length);
    }
    const identity: TransferIdentity = fewest !== most ? "uncertain" : "matched";
    for (let copy = 0; copy < most; copy++) {
      const sightings: Member[] = [];
      for (const copies of perFile.values()) {
        const member = copies[copy];
        if (member) sightings.push(member);
      }
      const [kept, ...rest] = sightings;
      if (!kept) continue;
      out.set(kept.id, {
        kept: true,
        fields: {
          transfer: `${prefix}:~${value}:${copy}`,
          identity,
          sightings: sightings.map((member) => sighting(member.edge, "value")),
        },
      });
      for (const member of rest) out.set(member.id, DROPPED);
    }
  }
}

/** What a reader of the case should know about its transfers' identity. */
export interface TransferDiagnostics {
  /** Positions stated with different values in different files, by transfer. */
  conflicts: string[];
  /** Transfers matched by value whose files disagree on how many there were. */
  uncertain: string[];
  /** Rows with no position that match more than one exact transfer, by file and line. */
  ambiguous: string[];
  /** The networks the case's transfers declare; more than one is a mix to resolve (ADR-032). */
  networks: string[];
}

/** Reads the diagnostics off the graph's funds edges, so a rebuild and an update agree. */
export function transferDiagnostics(graph: {
  forEachEdge(callback: (id: string, attributes: ChainEdge | { kind: string }) => void): void;
}): TransferDiagnostics {
  const conflicts = new Set<string>();
  const uncertain = new Set<string>();
  const ambiguous = new Set<string>();
  const networks = new Set<string>();
  graph.forEachEdge((_, edge) => {
    if (edge.kind !== "funds") return;
    const funds = edge as Funds;
    // An EVM chain is its own network; a Solana cluster has to be stated.
    if (funds.amount.chain === "solana" || funds.network) networks.add(funds.network ?? "unknown");
    if (!funds.transfer) return;
    if (funds.identity === "conflict") conflicts.add(funds.transfer);
    if (funds.identity === "uncertain") uncertain.add(funds.transfer);
    for (const seen of funds.sightings ?? [])
      if (seen.match === "ambiguous") ambiguous.add(`${seen.file}:${seen.line}`);
  });
  const sorted = (set: Set<string>) => [...set].sort();
  return {
    conflicts: sorted(conflicts),
    uncertain: sorted(uncertain),
    ambiguous: sorted(ambiguous),
    networks: sorted(networks),
  };
}
