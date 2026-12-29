import { z } from "zod";
import {
  addressFits,
  Chain,
  ChainAddress,
  chainKey,
  MovedAmount,
  TransactionId,
  transactionFits,
} from "../schema/chain";
import { HypothesisStatus } from "../schema/hypothesis";
import {
  Confidence,
  RelativePath,
  StatedConfidence,
  Text,
  Tier,
  Timestamp,
} from "../schema/primitives";

/**
 * The knowledge graph's node and edge model (ADR-019, 02-architecture "The knowledge graph").
 * Extractors return these; the index stores them in a graphology MultiDirectedGraph; every view is
 * a projection of them. Each kind, with an example, is in ./README.md.
 */

export const NodeKind = z.enum([
  "note",
  "wallet",
  "token",
  "tx",
  "program",
  "observation",
  "hypothesis",
  "receipt",
  "claim",
  "unresolved",
]);
export type NodeKind = z.infer<typeof NodeKind>;

export const EdgeKind = z.enum([
  "wikilink",
  "funds",
  "pays-fee-for",
  "signs",
  "cosigns",
  "launches",
  "cites",
  "supports",
  "contradicts",
  "derived-from",
  "mentions",
]);
export type EdgeKind = z.infer<typeof EdgeKind>;

/** Where a node or edge came from: a file in the case and a 1-based line and column in it. */
export const SourcePosition = z.strictObject({
  file: RelativePath,
  line: z.number().int().positive(),
  column: z.number().int().positive(),
});
export type SourcePosition = z.infer<typeof SourcePosition>;

// ---------------------------------------------------------------------------------------------
// Node ids. One rule per kind, so two extractors that see the same thing make the same node.

export const nodeId = {
  note: (path: string) => `note:${path}`,
  wallet: (chain: Chain, address: string) => `wallet:${chain}:${address}`,
  token: (chain: Chain, mint: string) => `token:${chain}:${mint}`,
  program: (chain: Chain, address: string) => `program:${chain}:${address}`,
  tx: (chain: Chain, signature: string) => `tx:${chain}:${signature}`,
  observation: (id: string) => `observation:${id}`,
  hypothesis: (id: string) => `hypothesis:${id}`,
  /** A receipt file in the case; a cited transaction is its `tx` node. */
  receipt: (path: string) => `receipt:${path}`,
  /** A claim block, by the note it's in and its `^id`. */
  claim: (path: string, blockId: string) => `claim:${path}#^${blockId}`,
  /** A chain key links to one thing however its hex is cased (ADR-046). */
  unresolved: (target: string) => `unresolved:${chainKey(target)}`,
} as const;

// ---------------------------------------------------------------------------------------------
// Nodes.

const node = <K extends NodeKind, S extends z.ZodRawShape>(kind: K, shape: S) =>
  z.strictObject({
    id: Text,
    kind: z.literal(kind),
    label: Text,
    source: SourcePosition,
    ...shape,
  });

/** An address is written as its chain writes one: `0x…` on Base, base58 on Solana. */
const onItsChain = ({ chain, address }: { chain: Chain; address: string }) =>
  addressFits(chain, address);
const NOT_ON_CHAIN = { message: "must be an address of its chain", path: ["address"] };
const addressed = { chain: Chain, address: ChainAddress };

/**
 * What someone said in public, and when (ADR-046). It is a note about their words: it has no tier,
 * and no view shows it as an observation.
 */
export const Statement = z.strictObject({
  /** null when the case doesn't say, or can't be read as a time: then it is undated. */
  time: Timestamp.nullable(),
  by: Text.nullable(),
});
export type Statement = z.infer<typeof Statement>;

/** A balance the case states for a wallet: the figure as written, in one asset, at one time. */
export const StatedBalance = z.strictObject({
  asset: Text,
  amount: z.string().regex(/^\d+(?:\.\d{1,30})?$/, "must be a plain decimal"),
  time: Timestamp,
});
export type StatedBalance = z.infer<typeof StatedBalance>;

/** A transaction that failed: what it would have sent, and where. It moved nothing (ADR-050). */
export const FailedTransfer = z.strictObject({
  to: ChainAddress,
  asset: Text,
  amount: z.string().regex(/^\d+(?:\.\d{1,30})?$/, "must be a plain decimal"),
  time: Timestamp,
  tx: TransactionId,
  nonce: z.number().int().nonnegative().optional(),
});
export type FailedTransfer = z.infer<typeof FailedTransfer>;

export const NoteNode = node("note", { path: RelativePath, statement: Statement.optional() });
/**
 * `part` and `stage` are what the case says of the wallet, never what Burn found: the part it plays
 * in words, and where the case map stands it. Neither says who owns it (ADR-046).
 *
 * `ledgers` are the assets whose every transfer of this wallet the case says it holds, and
 * `balances` what it says the wallet held, and when (ADR-050). Absent is unknown, never complete.
 * `failed` are its transactions that failed: they are no edge, because nothing moved.
 */
export const WalletNode = node("wallet", {
  ...addressed,
  part: Text.optional(),
  stage: z.number().int().min(0).max(99).optional(),
  ledgers: z.array(Text).optional(),
  balances: z.array(StatedBalance).optional(),
  failed: z.array(FailedTransfer).optional(),
}).refine(onItsChain, NOT_ON_CHAIN);
export const TokenNode = node("token", addressed).refine(onItsChain, NOT_ON_CHAIN);
export const ProgramNode = node("program", addressed).refine(onItsChain, NOT_ON_CHAIN);
export const TxNode = node("tx", { chain: Chain, signature: TransactionId }).refine(
  ({ chain, signature }) => transactionFits(chain, signature),
  { message: "must be a transaction of its chain", path: ["signature"] },
);
/** Whether an observation's reading was checked: against the chain, twice, or not yet. */
export const ObservationStatus = z.enum(["verified", "cross-verified", "draft"]);
export type ObservationStatus = z.infer<typeof ObservationStatus>;

/**
 * An observation is read from the chain, so its tier is always observed (ADR-031); `status` says
 * whether that reading was checked, and null means the case doesn't say. A record's confidence is
 * as the case states it, or null when it states none.
 */
export const ObservationNode = node("observation", {
  tier: z.literal("observed"),
  status: ObservationStatus.nullable(),
  confidence: StatedConfidence.nullable(),
});
export const HypothesisNode = node("hypothesis", {
  status: HypothesisStatus,
  confidence: StatedConfidence.nullable(),
});
export const ReceiptNode = node("receipt", { path: RelativePath });
export const ClaimNode = node("claim", { tier: Tier, confidence: Confidence });
/** A link target that doesn't exist yet. It stays a node so the gap is visible (BW-04-15). */
export const UnresolvedNode = node("unresolved", { target: Text });

export const GraphNode = z.discriminatedUnion("kind", [
  NoteNode,
  WalletNode,
  TokenNode,
  ProgramNode,
  TxNode,
  ObservationNode,
  HypothesisNode,
  ReceiptNode,
  ClaimNode,
  UnresolvedNode,
]);
export type GraphNode = z.infer<typeof GraphNode>;

// ---------------------------------------------------------------------------------------------
// Edges. Every edge carries its confidence, its tier, when it was first and last seen, and the
// file and position it came from. Layout is not evidence: nothing here is a position on screen.

/** Sightings in order; an undated side (null) can't be out of order. */
const seenInOrder = (value: { firstSeen?: unknown; lastSeen?: unknown }) =>
  typeof value.firstSeen !== "string" ||
  typeof value.lastSeen !== "string" ||
  Date.parse(value.firstSeen) <= Date.parse(value.lastSeen);

const edge = <K extends EdgeKind, S extends z.ZodRawShape>(kind: K, shape: S) =>
  z
    .strictObject({
      id: Text,
      kind: z.literal(kind),
      from: Text,
      to: Text,
      /** A number from 0 to 1, or a word kept as the case wrote it (ADR-031). */
      confidence: StatedConfidence,
      tier: Tier,
      /** null when the case has no time for it, which is shown as undated, never guessed. */
      firstSeen: Timestamp.nullable(),
      lastSeen: Timestamp.nullable(),
      source: SourcePosition,
      ...shape,
    })
    .refine(seenInOrder, { message: "lastSeen must not be before firstSeen", path: ["lastSeen"] });

export const WikilinkEdge = edge("wikilink", {});

/**
 * What the source says a transfer was (ADR-050): money arriving from a bridge, a wrapped coin
 * turned back into the coin, the chain's coin moved inside a transaction or by one, or several
 * transfers added up in one row.
 */
export const TransferEvent = z.enum([
  "bridge_arrival",
  "unwrap",
  "internal_native",
  "native_transfer",
  "aggregated_drain",
]);
export type TransferEvent = z.infer<typeof TransferEvent>;
const Ordinal = z.number().int().nonnegative();

/** One line of text: a cell of a table, or what a service wrote with a transaction. */
const Line = z.string().regex(/^[^\r\n]*\S[^\r\n]*$/, "must be one line that is not blank");

/**
 * What a bridge or a cross-chain swap service recorded with a transfer (ADR-051): which service,
 * whether the money went `in` to it or came `out` of it, the id it gives both sides, and the memo
 * the transaction carries. It is as the case states it. `other` is the transaction on the far side,
 * for a chain a case can't hold; it says where to look and is matched like any other record.
 */
export const BridgeRecord = z.strictObject({
  service: Line,
  side: z.enum(["in", "out"]),
  id: Line.optional(),
  memo: Line.optional(),
  other: z
    .strictObject({
      chain: Line,
      tx: Line,
      address: Line,
      asset: Line.optional(),
      amount: z
        .string()
        .regex(/^\d+(?:\.\d{1,30})?$/, "must be a plain decimal")
        .optional(),
      time: Timestamp.optional(),
      id: Line.optional(),
      memo: Line.optional(),
    })
    .optional(),
});
export type BridgeRecord = z.infer<typeof BridgeRecord>;

/**
 * Value moved from one wallet to another: an integer in the asset's base unit (lamports for
 * SOL, wei for ETH) with the chain, the asset and its decimals, and the transaction when there is one.
 */
export const FundsEdge = edge("funds", {
  amount: MovedAmount,
  tx: TransactionId.nullable(),
  /**
   * The case says it is dust: sent to put a lookalike address in front of someone, not to pay
   * them (ADR-046). It is a transfer like any other, and every view tells it from the money.
   */
  dust: z.literal(true).optional(),
  /**
   * Where in the transaction, when the source states it (ADR-032): `<outer>` or
   * `<outer>.<inner>`, then `#<leg>` when a leg is given.
   */
  position: z
    .string()
    .regex(/^\d+(\.\d+)?(#\d+)?$/)
    .optional(),
  /** What the source says it was, and where its transaction stands on the chain (ADR-050). */
  event: TransferEvent.optional(),
  block: Ordinal.optional(),
  txIndex: Ordinal.optional(),
  /** The sending account's count of its transactions, which orders two in one block. */
  nonce: Ordinal.optional(),
  /** What the bridge or swap service it went through recorded with it (ADR-051). */
  bridge: BridgeRecord.optional(),
  /** The network the source declares; absent is unknown. */
  network: Text.optional(),
  /** Added by the index (./identity.ts): the transfer's durable identity. */
  transfer: Text.optional(),
  identity: z.enum(["exact", "matched", "uncertain", "conflict"]).optional(),
  /** Every place in the case that records this transfer, in file order. */
  sightings: z
    .array(SourcePosition.extend({ match: z.enum(["exact", "value", "ambiguous"]) }))
    .optional(),
});
/**
 * A wallet paid a transaction's fee: from the wallet to the transaction (ADR-031). Paying for a
 * wallet's transactions isn't owning or funding that wallet, so this never runs between wallets.
 */
export const PaysFeeForEdge = edge("pays-fee-for", { tx: TransactionId });
/** A wallet signed a transaction: from the wallet to the transaction. */
export const SignsEdge = edge("signs", { tx: TransactionId });
/**
 * A table's `cosign` row as it states it: its sender co-signed with its receiver, in the
 * transaction when the row names one. It moves nothing.
 */
export const CosignsEdge = edge("cosigns", { tx: TransactionId.nullable() });
/**
 * A wallet created a token, from the wallet to the token, in the transaction when the list names
 * one (ADR-045). `creator-or-fee-payer` is a scan that couldn't tell which: a fee payer isn't
 * always the creator.
 */
export const LaunchesEdge = edge("launches", {
  tx: TransactionId.nullable(),
  role: z.enum(["creator", "creator-or-fee-payer"]),
});
export const CitesEdge = edge("cites", {});
export const SupportsEdge = edge("supports", {});
export const ContradictsEdge = edge("contradicts", {});
export const DerivedFromEdge = edge("derived-from", {});
/**
 * Plain text that names something the case defines: a record id, a wallet label, an address, a
 * signature or a note's title. Told apart from a written `[[link]]`, and never stronger evidence
 * than what it names (ADR-031).
 */
export const MentionsEdge = edge("mentions", {});

export const GraphEdge = z.discriminatedUnion("kind", [
  WikilinkEdge,
  FundsEdge,
  PaysFeeForEdge,
  SignsEdge,
  CosignsEdge,
  LaunchesEdge,
  CitesEdge,
  SupportsEdge,
  ContradictsEdge,
  DerivedFromEdge,
  MentionsEdge,
]);
export type GraphEdge = z.infer<typeof GraphEdge>;
export type GraphEdgeOf<K extends EdgeKind> = Extract<GraphEdge, { kind: K }>;
export type GraphNodeOf<K extends NodeKind> = Extract<GraphNode, { kind: K }>;

/**
 * Edges read from transactions: value moved, the roles wallets played in them, and token launches. The graph keeps
 * each once however many files record it, and a link to a wallet note stands for its wallet.
 */
export const CHAIN_EDGE_KINDS = ["funds", "pays-fee-for", "signs", "cosigns", "launches"] as const;
export type ChainEdgeKind = (typeof CHAIN_EDGE_KINDS)[number];
export type ChainEdge = GraphEdgeOf<ChainEdgeKind>;
const chainKinds = new Set<EdgeKind>(CHAIN_EDGE_KINDS);
export const isChainEdge = (edge: GraphEdge): edge is ChainEdge => chainKinds.has(edge.kind);

/**
 * How far an edge can be relied on (ADR-031, amendment 12): its tier, or `reported` for an
 * observed transfer or co-signing whose source names no transaction, so nobody can check it.
 */
export const Standing = z.enum(["observed", "reported", "derived", "hypothesis"]);
export type Standing = z.infer<typeof Standing>;
export const isReported = (edge: GraphEdge) =>
  (edge.kind === "funds" || edge.kind === "cosigns") &&
  edge.tier === "observed" &&
  edge.tx === null;
export const standingOf = (edge: GraphEdge): Standing =>
  isReported(edge) ? "reported" : edge.tier;
