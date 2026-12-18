/**
 * Investigation case model. The spine is reasoning, not rendering:
 * question -> hypothesis -> observations for and against -> open threads.
 * Entities and relations exist so a claim can be checked, and every graph, timeline or
 * drawer is a lens over this record.
 *
 * The core (sources and lineage, entities, relations, observations, hypotheses, threads) is shared.
 * Each investigative domain brings its own roles for entities and its own relation scopes, so one
 * domain's vocabulary never leaks into the other's.
 */
export type EvidenceLevel = "observed" | "derived" | "hypothesis";

export type CaseDomain = "market-operator" | "financial-exploit";

/** Per-domain classification. Add a domain here, not a value to another domain's list. */
export interface DomainVocabulary {
  /** Launches, funding structures, coordinated trading (KYLIE). */
  "market-operator": {
    entity:
      | "origin"
      | "dispenser"
      | "branch"
      | "collector"
      | "relay"
      | "deployer"
      | "structure-root"
      | "structure-hop"
      | "terminus"
      | "exit-hub"
      | "exit-wallet"
      | "destination"
      | "earner"
      | "token"
      | "unclassified";
    scope:
      | "internal"
      | "leaving"
      | "deployer-outbound"
      | "buyer-structure"
      | "exit-trace"
      | "other";
  };
  /** Exploits and drains: what was taken, how, and where it went (Rain). */
  "financial-exploit": {
    entity:
      | "attacker"
      | "victim"
      | "exploited-contract"
      | "funder"
      | "gas-supplier"
      | "relay"
      | "bridge-receiver"
      | "mixer"
      | "exchange"
      | "unclassified";
    scope: "funding" | "drain" | "exit" | "bridge" | "mixer";
  };
}
export type EntityKind<D extends CaseDomain = CaseDomain> = DomainVocabulary[D]["entity"];
export type RelationScope<D extends CaseDomain = CaseDomain> = DomainVocabulary[D]["scope"];

/**
 * What moved, never who owns what. Nothing here means `controlled_by`, `same_operator` or
 * `laundered`: those are conclusions, argued in observations, not edges.
 *  - funded / sent_to: `from` transferred to `to`.
 *  - withdrew: funds were withdrawn from `from` to `to` without `from` signing (an exploit drain).
 *  - bridged: `from` on one chain was paid out to `to` on another by a bridge order.
 */
export type RelationKind = "funded" | "sent_to" | "withdrew" | "bridged";

/**
 * One artifact the case rests on, with how it came to exist (after W3C PROV: an entity, the
 * activity that generated it, the entities that activity used). The provider is who served the
 * data, never a suspect: provenance says nothing about who controlled the wallets.
 *
 *  - acquired: fetched from a provider by a call or query. Its provider is a lineage root.
 *  - derived:  computed from other artifacts in this record; it inherits their roots.
 *  - recorded: written by an analyst; interpretation, not chain evidence.
 *
 * Unknown lineage is stated, not guessed: an acquired artifact whose provider the vault does not
 * record has no `provider`, and it never counts toward independent corroboration.
 */
export interface CaseSource {
  id: string;
  path: string;
  note?: string;
  activity: "acquired" | "derived" | "recorded";
  /** acquired: who served the data ("helius", "dune"). Absent when the vault does not record it. */
  provider?: string;
  /** acquired: the call or query ("getTransaction", "Q-PNL-001"). */
  method?: string;
  /** derived: the artifacts it was computed from. */
  derivedFrom?: string[];
  /** The script or query file that produced it, when the vault records one. */
  tool?: string;
  /** sha256 of the artifact as committed, so a changed file is a different source. */
  sha256: string;
}

export interface CaseEntity<D extends CaseDomain = CaseDomain> {
  id: string;
  address: string;
  kind: EntityKind<D>;
  /** When the case spans chains; otherwise the case's own chain. */
  chain?: string;
  label: string;
  /** Vault identifier such as WAL-010, when one exists. */
  vaultId?: string;
  /** Layers are lines of inquiry, so one entity can sit on several. */
  layers: string[];
  mesh?: { layer: string; ring: number };
  /** Destination character as classified in the exit trace. */
  destinationKind?: "SERVICE" | "SINK" | "ONWARD";
  /** Match against a preserved Dune query. Not independent proof of profit. */
  top300?: { rank: number; pnlUsd: number };
  /** The artifacts this rests on. More than one is not corroboration unless their lineages differ. */
  sourceIds: string[];
}

export interface CaseRelation<D extends CaseDomain = CaseDomain> {
  id: string;
  kind: RelationKind;
  from: string;
  to: string;
  level: EvidenceLevel;
  scope: RelationScope<D>;
  lamports?: number;
  /** Any asset on any chain, as an exact integer string in the asset's smallest unit. */
  amount?: { raw: string; decimals: number; asset: string };
  /**
   * A relationship group: this many moves of the same kind between the same parties, summarised.
   * Its sources list every move, so the count can be checked; `amount` is the group total.
   */
  count?: number;
  /** The program, contract or service the move went through (an exploited contract, a bridge). */
  via?: string;
  slot?: number;
  blockTime?: number;
  signature?: string;
  /** The artifacts this rests on. More than one is not corroboration unless their lineages differ. */
  sourceIds: string[];
}

export interface CaseObservation {
  id: string;
  title: string;
  /** Vault state, verbatim: verified, cross-verified... */
  state: string;
  level: EvidenceLevel;
  kind: "finding" | "methods";
  basis?: string;
  body: string;
  correctedBy?: string;
  corrects?: string[];
  /** The artifacts this rests on. More than one is not corroboration unless their lineages differ. */
  sourceIds: string[];
}

export interface HypothesisLink {
  observationId: string;
  effect: "strengthens" | "weakens" | "closes" | "reframes";
}

export interface CaseHypothesis {
  id: string;
  title: string;
  status: "open" | "weakened" | "closed";
  statusText: string;
  body: string;
  wouldStrengthen: string[];
  wouldWeaken: string[];
  links: HypothesisLink[];
  /** The artifacts this rests on. More than one is not corroboration unless their lineages differ. */
  sourceIds: string[];
}

export interface CaseThread {
  id: string;
  question: string;
  nextStep: string;
  priority: number;
  hypothesisId?: string;
  entityIds: string[];
  /** Must never leave the private workspace, for example an uncontrolled cohort. */
  doNotPublish?: boolean;
  /** The artifacts this rests on. More than one is not corroboration unless their lineages differ. */
  sourceIds: string[];
}

/** The record of what was believed, what replaced it, and what caused the change. */
export interface CaseCorrection {
  id: string;
  date: string;
  believed: string;
  replacedBy: string;
  observationId: string;
}

/** Sources that disagree stay visible until someone with authority resolves them. */
export interface CaseDispute {
  id: string;
  subject: string;
  positions: string[];
  treatment: string;
  resolved: boolean;
  ruling?: string;
}

export interface CaseEvent {
  id: string;
  time: string;
  slot?: number;
  title: string;
  level: EvidenceLevel;
  observationIds: string[];
  entityIds: string[];
}

export interface InvestigationCase<D extends CaseDomain = CaseDomain> {
  id: string;
  title: string;
  domain: D;
  /** The chain the case starts on; entities on other chains say so themselves. */
  chain: string;
  status: string;
  question: string;
  standing: string;
  builtFrom: { repository: string; branch: string; commit: string; builtAt: string };
  sources: CaseSource[];
  hypotheses: CaseHypothesis[];
  observations: CaseObservation[];
  threads: CaseThread[];
  corrections: CaseCorrection[];
  disputes: CaseDispute[];
  events: CaseEvent[];
  entities: CaseEntity<D>[];
  relations: CaseRelation<D>[];
}
