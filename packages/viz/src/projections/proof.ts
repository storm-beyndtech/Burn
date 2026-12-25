import type { CaseIndex, GraphNodeOf, NodeKind, Tier } from "@burn/case-model";
import { nodeId } from "@burn/case-model";

/**
 * BW-06-30: what a hypothesis or a claim rests on (09-visualization, "ProofView"). Read from the
 * index and never stronger than it: `backed` means the case says the reading was checked and holds
 * every receipt it cites. Whether a receipt still matches the chain is `burn verify`'s answer,
 * which the index doesn't have, so nothing here is called verified.
 */

/** What a proof can be drawn for. */
export type ProofSubjectNode = GraphNodeOf<"hypothesis"> | GraphNodeOf<"claim">;

/**
 * - `backed`: checked, and every receipt it cites is in the case.
 * - `unchecked`: its receipts are in the case, which doesn't say the reading was checked.
 * - `gap`: a receipt it cites isn't in the case, or it cites none.
 */
export type ProofState = "backed" | "unchecked" | "gap";

/** One piece of evidence for or against the subject. */
export interface Evidence {
  id: string;
  kind: NodeKind;
  label: string;
  /** Null for a citation that points at nothing: what isn't there has no tier. */
  tier: Tier | null;
  state: ProofState;
  /** The receipts under it that the case holds, by node id. Its own id when it is a receipt. */
  receipts: readonly string[];
  /** The receipts it cites that the case doesn't hold, as they are written. */
  missing: readonly string[];
}

/** Evidence of one tier on one side. Tiers never share a list. */
export interface EvidenceGroup {
  side: "for" | "against";
  tier: Tier | null;
  evidence: readonly Evidence[];
}

export interface Proof {
  id: string;
  kind: "hypothesis" | "claim";
  label: string;
  /** The note it is written in. Many claims share their words; the note tells them apart. */
  file: string;
  /** A claim's tier. A hypothesis is one: its evidence has tiers, it has none of its own. */
  tier: Tier;
  /** A hypothesis's status as the case states it. */
  status: GraphNodeOf<"hypothesis">["status"] | null;
  confidence: ProofSubjectNode["confidence"];
  /** For first, then against; in each, what is missing, then observed, derived and hypothesis. */
  groups: readonly EvidenceGroup[];
  /** Counts over the evidence for it. */
  supports: { total: number; backed: number };
  /** Pieces of evidence on either side that have a gap. */
  gaps: number;
}

export interface ProofProjection {
  /** Every hypothesis, then every claim by tier; in each, those with gaps or no support first. */
  proofs: readonly Proof[];
  byId: ReadonlyMap<string, Proof>;
}

/** What is missing comes first: it is what a reader has to know before the rest. */
const TIERS: readonly (Tier | null)[] = [null, "observed", "derived", "hypothesis"];
const SIDES = ["for", "against"] as const;
const RECEIPT_KINDS: ReadonlySet<NodeKind> = new Set(["tx", "receipt"]);

/** A claim's words as they read: without its closing list of receipts or the links' brackets. */
export function proofLabel(label: string): string {
  const words = label
    .replace(/\s*Receipts?:\s*(?:!?\[\[[^\]]*\]\][\s,;.]*)+$/i, "")
    .replace(/!?\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .trim();
  return words || label;
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** Gaps first in a list, then by id. */
const gapsFirst = (a: Evidence, b: Evidence) =>
  Number(b.state === "gap") - Number(a.state === "gap") || byText(a.id, b.id);

export function projectProof(index: CaseIndex): ProofProjection {
  const { graph } = index;
  const ids = (kind: NodeKind) => [...(index.nodesByKind.get(kind) ?? [])];

  /** What a claim or a note cites: the receipts in the case, and the targets that aren't. */
  const cited = (claims: readonly string[]) => {
    const receipts = new Set<string>();
    const missing = new Set<string>();
    for (const claim of claims)
      graph.forEachOutEdge(claim, (_edge, { kind }, _from, to) => {
        if (kind !== "cites") return;
        const node = graph.getNodeAttributes(to);
        if (node.kind === "unresolved") missing.add(node.target);
        else if (RECEIPT_KINDS.has(node.kind)) receipts.add(to);
      });
    return { receipts: [...receipts].sort(byText), missing: [...missing].sort(byText) };
  };

  // An observation's receipts are what its own note and the claims in it cite.
  const claimsIn = new Map<string, string[]>();
  for (const id of ids("claim")) {
    const { file } = graph.getNodeAttributes(id).source;
    const list = claimsIn.get(file);
    if (list) list.push(id);
    else claimsIn.set(file, [id]);
  }

  const evidence = (id: string): Evidence => {
    const node = graph.getNodeAttributes(id);
    const base = { id, kind: node.kind, label: proofLabel(node.label) };
    if (node.kind === "unresolved")
      return { ...base, tier: null, state: "gap", receipts: [], missing: [node.target] };
    // A transaction or a receipt file is the receipt: being in the case is all there is to say.
    if (RECEIPT_KINDS.has(node.kind))
      return { ...base, tier: "observed", state: "backed", receipts: [id], missing: [] };
    let claims: readonly string[] = [];
    let checked = false;
    let tier: Tier = "hypothesis";
    if (node.kind === "observation") {
      claims = node.sources.flatMap(({ file }) => [
        nodeId.note(file),
        ...(claimsIn.get(file) ?? []),
      ]);
      checked = node.status === "verified" || node.status === "cross-verified";
      tier = "observed";
    } else if (node.kind === "claim") {
      claims = [id];
      tier = node.tier;
    }
    const { receipts, missing } = cited(claims);
    const state =
      missing.length > 0 || receipts.length === 0 ? "gap" : checked ? "backed" : "unchecked";
    return { ...base, tier, state, receipts, missing };
  };

  const proof = (id: string): Proof => {
    const node = graph.getNodeAttributes(id) as ProofSubjectNode;
    // Two files can state one link, each at its own tier: the evidence is still one thing.
    const sides = { for: new Set<string>(), against: new Set<string>() };
    graph.forEachInEdge(id, (_edge, { kind }, from) => {
      if (kind === "supports") sides.for.add(from);
      else if (kind === "contradicts") sides.against.add(from);
    });
    if (node.kind === "claim")
      graph.forEachOutEdge(id, (_edge, { kind }, _from, to) => {
        if (kind === "cites") sides.for.add(to);
      });
    const all = {
      for: [...sides.for].map(evidence).sort(gapsFirst),
      against: [...sides.against].map(evidence).sort(gapsFirst),
    };
    const groups = SIDES.flatMap((side) =>
      TIERS.map((tier) => ({ side, tier, evidence: all[side].filter((e) => e.tier === tier) })),
    ).filter((group) => group.evidence.length > 0);
    return {
      id,
      kind: node.kind,
      label: proofLabel(node.label),
      file: node.source.file,
      tier: node.kind === "claim" ? node.tier : "hypothesis",
      status: node.kind === "hypothesis" ? node.status : null,
      confidence: node.confidence,
      groups,
      supports: {
        total: all.for.length,
        backed: all.for.filter(({ state }) => state === "backed").length,
      },
      gaps: [...all.for, ...all.against].filter(({ state }) => state === "gap").length,
    };
  };

  /** Weakest first: nothing for it, then the most gaps, then the id. */
  const weakness = (p: Proof) => (p.supports.total === 0 ? Number.POSITIVE_INFINITY : p.gaps);
  const weakestFirst = (a: Proof, b: Proof) =>
    weakness(a) === weakness(b) ? byText(a.id, b.id) : weakness(b) - weakness(a);
  const claims = ids("claim").map(proof);
  const proofs = [
    ...ids("hypothesis").map(proof).sort(weakestFirst),
    ...TIERS.flatMap((tier) => claims.filter((p) => p.tier === tier).sort(weakestFirst)),
  ];
  return { proofs, byId: new Map(proofs.map((p) => [p.id, p])) };
}
