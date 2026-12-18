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
 * Networks are never merged: the same signature on two networks is two transactions. The kept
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

/**
 * Settles one transaction's edges of one kind, given in file order (file, then position in the
 * file). Returns, for every member, whether the graph keeps it and what a kept funds edge adds.
 */
export function settleGroup(members: readonly Member[]): Map<string, Settled> {
  const out = new Map<string, Settled>();
  const [first] = members;
  if (!first) return out;
  if (first.edge.kind !== "funds") {
    // Roles: the same role read from two files is kept from the first; one file's are its own.
    const winners = new Map<string, string>();
    for (const member of members) {
      const key = `${member.from}|${member.to}`;
      const winner = winners.get(key) ?? member.edge.source.file;
      winners.set(key, winner);
      out.set(member.id, { kept: winner === member.edge.source.file });
    }
    return out;
  }
  const byNetwork = new Map<string, Member[]>();
  for (const member of members) {
    const network = (member.edge as Funds).network ?? "unknown";
    byNetwork.set(network, [...(byNetwork.get(network) ?? []), member]);
  }
  for (const [network, list] of byNetwork) settleFunds(network, list, out);
  return out;
}

const valueKey = (member: Member) => {
  const { amount } = member.edge as Funds;
  return `${member.from}|${member.to}|${amount.asset}|${amount.units}`;
};

function settleFunds(network: string, members: Member[], out: Map<string, Settled>) {
  const tx = (members[0]?.edge as Funds | undefined)?.tx ?? "";
  const prefix = `solana:${network}:${tx}`;
  /** Exact transfers by value, for rows with no position to attach to. */
  const exactByValue = new Map<string, TransferFields[]>();

  // Exact: by position, then by value within it.
  const positions = new Map<string, Member[]>();
  const loose: Member[] = [];
  for (const member of members) {
    const position = (member.edge as Funds).position;
    if (position !== undefined && tx)
      positions.set(position, [...(positions.get(position) ?? []), member]);
    else loose.push(member);
  }
  for (const [position, list] of positions) {
    const values = new Map<string, Member[]>();
    for (const member of list)
      values.set(valueKey(member), [...(values.get(valueKey(member)) ?? []), member]);
    const identity: TransferIdentity = values.size > 1 ? "conflict" : "exact";
    for (const [value, same] of values) {
      const fields: TransferFields = {
        transfer: `${prefix}:${position}`,
        identity,
        sightings: same.map((member) => sighting(member.edge, "exact")),
      };
      for (const [index, member] of same.entries())
        out.set(member.id, index === 0 ? { kept: true, fields } : { kept: false });
      exactByValue.set(value, [...(exactByValue.get(value) ?? []), fields]);
    }
  }

  // Rows with no position: attach to exact transfers when there are any of that value.
  const fallback = new Map<string, Member[]>();
  for (const member of loose) {
    const candidates = exactByValue.get(valueKey(member));
    if (!candidates) {
      fallback.set(valueKey(member), [...(fallback.get(valueKey(member)) ?? []), member]);
      continue;
    }
    const match = candidates.length === 1 ? "value" : "ambiguous";
    for (const fields of candidates) fields.sightings.push(sighting(member.edge, match));
    out.set(member.id, { kept: false });
  }

  // The fallback: the nth copy in one file is the nth copy in another.
  for (const [value, list] of fallback) {
    const perFile = new Map<string, Member[]>();
    for (const member of list) {
      const file = member.edge.source.file;
      perFile.set(file, [...(perFile.get(file) ?? []), member]);
    }
    const counts = new Set([...perFile.values()].map((copies) => copies.length));
    const identity: TransferIdentity = counts.size > 1 ? "uncertain" : "matched";
    const most = Math.max(...counts);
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
      for (const member of rest) out.set(member.id, { kept: false });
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
    networks.add(funds.network ?? "unknown");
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
