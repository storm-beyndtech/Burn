import {
  type CaseIndex,
  createQueryApi,
  type EdgeKind,
  type GraphEdge,
  type IndexedNode,
  isChainEdge,
  isReported,
  mentionable,
  type NodeKind,
  nameWords,
  nodeId,
  type QueryApi,
  TransactionId,
  textWords,
} from "@burn/case-model";
import type { Backlink, Claim, ClaimReceipt } from "@burn/ui";
import { type Job, proofLabel, type When, whenOf } from "@burn/viz";
import { jobsIn } from "../../jobs";
import { type Flow, flowOf, keyOf, type Party, partyOf } from "./money";

/** What the Inspector says about one node of the case, each part with the nodes it can go to. */

/** A receipt, a claim or a link that knows its node, so pressing it can select that node. */
type At<T> = T & { node: string };
export type InspectedReceipt = At<ClaimReceipt>;
export type InspectedClaim = Omit<At<Claim>, "receipts"> & {
  receipts: readonly InspectedReceipt[];
};
export type InspectedLink = At<Required<Backlink>> & { file: string; line: number };

export interface Inspected {
  node: IndexedNode;
  /** The node's name, without a link's brackets or a shortened address's ellipsis. */
  title: string;
  /**
   * Every claim, observation and hypothesis about it, in the order the case has them, then what
   * Burn's pattern rules find in its transfers (ADR-050), in the order each began.
   */
  claims: readonly InspectedClaim[];
  /** What those cite, and the node itself when it is a receipt. Each once. */
  receipts: readonly InspectedReceipt[];
  links: readonly InspectedLink[];
  /** For a wallet: its job on the map, and the rule that gave it (ADR-044). */
  job: Job | null;
  /**
   * For a wallet, what came in and what went out; for a transaction, who paid and who was paid.
   * Only transfers that name their transaction: the ones that name none are counted apart (ADR-031).
   */
  money: { in: Flow; out: Flow; reported: number; dust: number } | null;
  /** For a wallet, the tokens it launched; for a token, who launched it. */
  launches: readonly Party[];
  /** The first and last time the chain reads place it at; null when none has a time. */
  seen: { first: When; last: When } | null;
  /** For a transaction: who paid its fee. */
  feePayer: Party | null;
}

export const KIND: Record<NodeKind, string> = {
  note: "Note",
  wallet: "Wallet",
  token: "Token",
  tx: "Transaction",
  program: "Program",
  observation: "Observation",
  hypothesis: "Hypothesis",
  receipt: "Receipt",
  claim: "Claim",
  unresolved: "Missing",
};

/** How a link reads, for the kinds that are links and not chain reads. */
const LINK: Partial<Record<EdgeKind, string>> = {
  wikilink: "Links to it",
  mentions: "Mentions it",
  cites: "Cites it",
  supports: "Supports it",
  contradicts: "Contradicts it",
  "derived-from": "Derived from it",
};

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const titleOf = (node: IndexedNode) => {
  if (node.kind === "unresolved") return node.target;
  if (node.kind === "claim" || node.kind === "hypothesis") return proofLabel(node.label);
  return node.label;
};

/** `OBS-014: The desk` and `OBS-014 — The desk` are a record's name and what it says. */
export function named(title: string): { name?: string; text: string } {
  const [, name, text] = /^([A-Z]+-\d+[A-Z]?)(?::| [—–-]) (.+)$/s.exec(title) ?? [];
  return name !== undefined && text !== undefined ? { name, text } : { text: title };
}

/** Whether a text says one of the names, word for word. */
function says(text: string, names: readonly (readonly string[])[]): boolean {
  const words = textWords(text);
  return names.some((name) =>
    words.some((_, at) => name.every((word, step) => words[at + step] === word)),
  );
}

/** `api` is kept by the caller: its list of transactions is built once for the whole case. */
export function inspect(
  index: CaseIndex,
  id: string,
  api: QueryApi = createQueryApi(index),
): Inspected | null {
  const { graph } = index;
  if (!graph.hasNode(id)) return null;
  const node = graph.getNodeAttributes(id);
  const every = (kind: NodeKind) => [...(index.nodesByKind.get(kind) ?? [])];

  const receiptOf = (to: string): InspectedReceipt | null => {
    const target = graph.getNodeAttributes(to);
    if (target.kind === "tx") return { node: to, id: target.signature, type: "tx" };
    if (target.kind === "receipt") return { node: to, id: target.path, type: "file" };
    if (target.kind === "observation")
      return { node: to, id: to.slice("observation:".length), type: "obs" };
    if (target.kind !== "unresolved") return null;
    const type = TransactionId.safeParse(target.target).success ? "tx" : "obs";
    return { node: to, id: target.target, type, missing: true };
  };
  const unique = (receipts: readonly (InspectedReceipt | null)[]) => {
    const found = new Map<string, InspectedReceipt>();
    for (const receipt of receipts) if (receipt) found.set(receipt.node, receipt);
    return [...found.values()];
  };
  const cited = (claim: string) =>
    graph
      .filterOutEdges(claim, (_edge, { kind }) => kind === "cites")
      .map((edge) => receiptOf(graph.target(edge)));

  // A record is its note, and what that note and the claims in it cite is what the record rests on.
  const claimsIn = new Map<string, string[]>();
  for (const claim of every("claim")) {
    const { file } = graph.getNodeAttributes(claim).source;
    claimsIn.set(file, [...(claimsIn.get(file) ?? []), claim]);
  }
  const claimOf = (about: string): InspectedClaim | null => {
    const made = graph.getNodeAttributes(about);
    const base = { id: about, node: about, ...named(titleOf(made)) };
    if (made.kind === "claim")
      return {
        ...base,
        tier: made.tier,
        confidence: made.confidence,
        receipts: unique(cited(about)),
      };
    if (made.kind === "observation") {
      const claims = made.sources.flatMap(({ file }) => [
        nodeId.note(file),
        ...(claimsIn.get(file) ?? []),
      ]);
      return {
        ...base,
        tier: "observed",
        confidence: made.confidence,
        receipts: unique(claims.flatMap(cited)),
      };
    }
    if (made.kind !== "hypothesis") return null;
    const evidence = graph.filterInEdges(about, (_edge, { kind }) => kind === "supports");
    return {
      ...base,
      tier: "hypothesis",
      confidence: made.confidence,
      receipts: unique(evidence.map((edge) => receiptOf(graph.source(edge)))),
    };
  };

  // What is about it: what names it, what its own notes claim, and what is for or against it.
  const about = new Set<string>();
  // The notes that are its own: the note its `address` or `id` is written in. What they claim is
  // about it, and a link to one of them is a link to it. A claim is only a part of its note,
  // and what is missing has none: the note that names it is a link to it.
  const own = new Set<string>();
  if (node.kind === "note") own.add(id);
  else if (node.kind !== "claim" && node.kind !== "unresolved")
    graph.forEachInEdge(id, (_edge, { kind, source: at }, from) => {
      const here = node.sources.some(
        (each) => each.file === at.file && each.line === at.line && each.column === at.column,
      );
      if (kind === "wikilink" && here) own.add(from);
    });
  const files = new Set([...own].map((note) => graph.getNodeAttributes(note).source.file));
  const names = [titleOf(node), keyOf(node)].flatMap((name) => {
    // A shortened address isn't a name, and one ordinary word is no mention (case-model).
    const words = name && !name.includes("…") && mentionable(name) ? nameWords(name) : undefined;
    return words ? [words] : [];
  });
  for (const file of files) for (const claim of claimsIn.get(file) ?? []) about.add(claim);
  if (names.length > 0)
    for (const claim of every("claim"))
      if (says(graph.getNodeAttributes(claim).label, names)) about.add(claim);
  const linkedFrom = new Set<string>();
  const links: InspectedLink[] = [];
  for (const target of new Set([id, ...own]))
    graph.forEachEdge(target, (_edge, { kind, source: at }, from, to) => {
      const words = LINK[kind];
      if (!words) return;
      if (kind === "supports" || kind === "contradicts") about.add(from === target ? to : from);
      if (to !== target || own.has(from)) return;
      if (kind === "cites") about.add(from);
      linkedFrom.add(at.file);
      links.push({
        node: from,
        from: titleOf(graph.getNodeAttributes(from)),
        context: "",
        at: `line ${at.line}`,
        title: `${words}, line ${at.line}`,
        file: at.file,
        line: at.line,
      });
    });
  // One line can name it twice, or name both it and its note: that is one link.
  const onceEach = new Map(links.map((link) => [`${link.node} ${link.file} ${link.line}`, link]));
  links.splice(0, links.length, ...onceEach.values());
  links.sort((a, b) => byText(a.file, b.file) || a.line - b.line || byText(a.node, b.node));
  for (const kind of ["observation", "hypothesis"] as const)
    for (const record of every(kind)) {
      const { file } = graph.getNodeAttributes(record).source;
      if (files.has(file) || linkedFrom.has(file)) about.add(record);
    }
  about.delete(id);
  const claims = [...about].flatMap((each) => claimOf(each) ?? []);
  const place = ({ node: at }: InspectedClaim) => graph.getNodeAttributes(at).source;
  claims.sort(
    (a, b) =>
      byText(place(a).file, place(b).file) ||
      place(a).line - place(b).line ||
      byText(a.node, b.node),
  );

  // What is said about it is listed with its tier: a link from there is the same thing twice. A note
  // that links to it on many lines is one note.
  const told = new Set(claims.map((claim) => place(claim).file));
  const once = new Map<string, InspectedLink & { more: number }>();
  for (const { node: at, from, context, at: where, title, file, line } of links) {
    if (about.has(at) || told.has(file)) continue;
    const seenAt = once.get(at);
    once.set(
      at,
      seenAt
        ? { ...seenAt, more: seenAt.more + 1 }
        : { node: at, from, context, at: where, title, file, line, more: 0 },
    );
  }
  const linked = [...once.values()].map(({ more, ...link }) =>
    more > 0
      ? { ...link, at: `${link.at} +${more}`, title: `${link.title}, and ${more} more` }
      : link,
  );

  // What the rules find is worked out from the transfers, so it is derived, and it rests on every
  // transaction it counted. Its name is its rule: the case didn't write it. No rule says how sure.
  const patterns = api.patterns(id).map((finding): InspectedClaim => {
    // Each on its own chain: what crossed a bridge has transactions on two.
    const receipts = finding.txNodes.map((node): InspectedReceipt => {
      const tx = node.slice(node.lastIndexOf(":") + 1);
      if (graph.hasNode(node)) return { node, id: tx, type: "tx" };
      const named = nodeId.unresolved(tx);
      return { node: graph.hasNode(named) ? named : node, id: tx, type: "tx", missing: true };
    });
    return {
      id: finding.id,
      // It has no node of its own: it opens at the first transaction the case holds.
      node: (receipts.find(({ missing }) => !missing) ?? receipts[0])?.node ?? id,
      name: `${finding.rule}@${finding.version}`,
      // What it says of this wallet or transaction alone, where that isn't the whole (ADR-051).
      text: finding.notes?.[id] ?? [finding.statement, ...finding.gaps].join(" "),
      tier: finding.tier,
      confidence: null,
      receipts,
    };
  });

  const record = claimOf(id);
  // On an EVM chain a transfer's receipt is its transaction's hash (ADR-046), so a wallet rests on
  // the transactions of its transfers, in the order they happened.
  const hashes: (InspectedReceipt | null)[] = [];
  if (node.kind === "wallet" && node.chain !== "solana") {
    const moves = graph
      .mapEdges(id, (_edge, edge) => edge)
      .filter((edge) => edge.kind === "funds" && edge.tx !== null)
      .sort((a, b) => byText(a.firstSeen ?? "", b.firstSeen ?? ""));
    for (const { amount, tx } of moves as (GraphEdge & { kind: "funds"; tx: string })[])
      hashes.push(receiptOf(nodeId.tx(amount.chain, tx)));
  }
  // A record's receipts are what it rests on. Anything else shows them under what is said about it.
  const receipts = record ? record.receipts : unique(hashes);

  let seen: Inspected["seen"] = null;
  const see = (edge: GraphEdge) => {
    const when = whenOf(edge);
    if (!when) return;
    seen = {
      first: seen && seen.first.time <= when.time ? seen.first : when,
      last: seen && seen.last.time >= when.time ? seen.last : when,
    };
  };
  const jobs = jobsIn(index);
  const moved: { in: GraphEdge[]; out: GraphEdge[] } = { in: [], out: [] };
  let reported = 0;
  let dust = 0;
  let feePayer: Party | null = null;
  const launches: Party[] = [];
  if (node.kind === "tx") {
    for (const edge of api.inTransaction(node.signature)) {
      const attributes = graph.getEdgeAttributes(edge);
      if (attributes.kind === "funds" && attributes.dust) dust += 1;
      else if (attributes.kind === "funds") {
        moved.in.push(attributes);
        moved.out.push(attributes);
      }
      if (attributes.kind === "pays-fee-for") feePayer = partyOf(index, graph.source(edge), jobs);
      see(attributes);
    }
  } else
    graph.forEachEdge(id, (_edge, attributes, from, to) => {
      if (!isChainEdge(attributes)) return;
      see(attributes);
      if (attributes.kind === "launches")
        launches.push(partyOf(index, to === id ? from : to, jobs));
      if (node.kind !== "wallet" || attributes.kind !== "funds") return;
      // Bait to put a lookalike in front of someone: neither its sum nor its sender is money (ADR-046).
      if (attributes.dust) dust += 1;
      else if (isReported(attributes)) reported += 1;
      else moved[to === id ? "in" : "out"].push(attributes);
    });
  const money =
    node.kind === "wallet" || node.kind === "tx"
      ? {
          in: flowOf(index, moved.in, "from", jobs),
          out: flowOf(index, moved.out, "to", jobs),
          reported,
          dust,
        }
      : null;

  return {
    node,
    title: titleOf(node),
    claims: [...claims, ...patterns],
    receipts,
    links: linked,
    job: node.kind === "wallet" ? (jobs.get(id) ?? null) : null,
    money,
    launches,
    seen,
    feePayer,
  };
}
