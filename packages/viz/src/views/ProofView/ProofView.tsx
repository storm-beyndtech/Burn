import type { CaseIndex, NodeKind, Tier } from "@burn/case-model";
import { ScrollArea } from "@burn/ui";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  type Evidence,
  type EvidenceGroup,
  type Proof,
  type ProofState,
  projectProof,
} from "../../projections/proof";
import {
  type SelectionStore,
  selection as sessionSelection,
  useSelection,
} from "../../store/selection";
import styles from "./ProofView.module.css";

export interface ProofViewState {
  /** The hypothesis or claim whose proof is open; null lists them all. */
  subject: string | null;
}

export const defaultProofViewState: ProofViewState = { subject: null };

export type ProofViewProps = {
  /** The case's knowledge-graph index; null while the case loads. */
  index: CaseIndex | null;
  /** Why the case couldn't be read. Shown instead of the proof. */
  error?: string | null;
  /** The view's own state, kept by its host; the view keeps its own when absent. */
  state?: ProofViewState;
  onStateChange?: (next: ProofViewState) => void;
  /** The selection every view shares; the session's store by default. */
  store?: SelectionStore;
  className?: string;
};

/** The tree's geometry in px: one height for every card, so the links need no measuring. */
const CARD = 60;
const GAP = 8;
const HEAD = 28;
const LINKS = 56;

const TIER: Record<Tier, string> = {
  observed: "Observed",
  derived: "Derived",
  hypothesis: "Hypothesis",
};
const KIND: Record<NodeKind, string> = {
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
const STATE: Record<ProofState, string> = {
  backed: "Backed",
  unchecked: "Not checked",
  gap: "Gap",
};

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** A citation is one card: it is the receipt, or where one should be. */
const isCitation = ({ kind }: Evidence) =>
  kind === "tx" || kind === "receipt" || kind === "unresolved";
const stateWord = (evidence: Evidence) =>
  !isCitation(evidence)
    ? STATE[evidence.state]
    : evidence.state === "gap"
      ? "Not in the case"
      : "In the case";
/** How a piece of evidence is coloured: a gap, or which side it holds for; plain when unchecked. */
const toneOf = (side: EvidenceGroup["side"], { state }: Evidence) =>
  state === "backed" ? side : state === "gap" ? "gap" : "plain";
const classes = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");
/** The note a claim is in, by its file's name. */
const noteName = ({ file }: Proof) => file.slice(file.lastIndexOf("/") + 1).replace(/\.md$/, "");

/** What the receipts' card says about one piece of evidence. */
function receiptWords({ receipts, missing }: Evidence): { head: string; detail: string } {
  if (receipts.length + missing.length === 0)
    return { head: "No receipt cited", detail: "Nothing to check it against" };
  if (receipts.length === 0) return { head: "Not in the case", detail: missing.join(", ") };
  if (missing.length > 0)
    return {
      head: `${receipts.length} of ${count(receipts.length + missing.length, "receipt")} in the case`,
      detail: `Missing ${missing.join(", ")}`,
    };
  return { head: `${count(receipts.length, "receipt")} in the case`, detail: "Cited in its note" };
}

/** The proof in a sentence or two, as it would be read aloud. */
function summary({ supports, gaps, groups }: Proof): string {
  const against = groups
    .filter(({ side }) => side === "against")
    .reduce((sum, { evidence }) => sum + evidence.length, 0);
  const parts = [
    supports.total === 0
      ? "Nothing in the case supports it"
      : `${supports.backed} of ${count(supports.total, "support")} backed`,
  ];
  if (against > 0) parts.push(`${against} against`);
  if (gaps > 0) parts.push(count(gaps, "gap"));
  return parts.join(" · ");
}

const about = (proof: Proof) =>
  [
    noteName(proof),
    KIND[proof.kind],
    proof.kind === "claim" ? TIER[proof.tier] : proof.status,
    `confidence ${proof.confidence}`,
  ]
    .filter(Boolean)
    .join(" · ");

const groupTitle = ({ side, tier }: EvidenceGroup) =>
  `${side === "for" ? "For" : "Against"} · ${tier ? TIER[tier] : "Missing"}`;

/** Each group's top edge and the tree's height. */
function placeGroups(groups: readonly EvidenceGroup[]) {
  let y = 0;
  const placed = groups.map((group) => {
    const top = y;
    y += HEAD + group.evidence.length * (CARD + GAP);
    return { group, top };
  });
  return { placed, height: Math.max(y, HEAD + CARD) };
}

/** The overview's lists: hypotheses, then the claims of each tier, never in one list. */
function sections(proofs: readonly Proof[]) {
  const of = (title: string, keep: (proof: Proof) => boolean) => ({
    title,
    proofs: proofs.filter(keep),
  });
  return [
    of("Hypotheses", ({ kind }) => kind === "hypothesis"),
    ...(["observed", "derived", "hypothesis"] as const).map((tier) =>
      of(`Claims · ${TIER[tier]}`, (proof) => proof.kind === "claim" && proof.tier === tier),
    ),
  ].filter((section) => section.proofs.length > 0);
}

/**
 * Why the case believes something, and where that is weak: one hypothesis or claim, what it rests
 * on, and the receipts under that (09-visualization). It says what the case records. Whether a
 * receipt still matches the chain is `burn verify`'s answer, so the view never says verified.
 */
export function ProofView({
  index,
  error = null,
  state: given,
  onStateChange,
  store = sessionSelection,
  className,
}: ProofViewProps) {
  const [own, setOwn] = useState(defaultProofViewState);
  const { subject } = given ?? own;
  const selectedIds = useSelection((s) => s.selectedIds, store);
  const hoveredId = useSelection((s) => s.hoveredId, store);
  const { select, hover } = store.getState();

  const projection = useMemo(() => (index && !error ? projectProof(index) : null), [index, error]);
  const proof = (subject && projection?.byId.get(subject)) || null;

  const open = (next: string | null) => {
    if (next === subject) return;
    setOwn({ subject: next });
    onStateChange?.({ subject: next });
  };

  // A hypothesis or claim picked in any view opens here; anything else leaves the proof as it is.
  const picked = selectedIds.length === 1 ? (selectedIds[0] ?? null) : null;
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    if (picked && projection?.byId.has(picked)) openRef.current(picked);
  }, [picked, projection]);

  // Opening a proof, or going back, takes away the button that had the focus: hand it on.
  const root = useRef<HTMLDivElement>(null);
  const cameFrom = useRef<string | null>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    const target = subject
      ? root.current?.querySelector<HTMLElement>("[data-proof-back]")
      : [...(root.current?.querySelectorAll<HTMLElement>("[data-node-id]") ?? [])].find(
          (each) => each.dataset.nodeId === cameFrom.current,
        );
    target?.focus();
  }, [subject]);

  const pick = (id: string) => {
    if (projection?.byId.has(id) && id !== subject) {
      moved.current = true;
      cameFrom.current = id;
      open(id);
    }
    select([id]);
  };
  /** What every button that stands for a node shares: the selection and the hover. */
  const nodeProps = (id: string) => ({
    type: "button" as const,
    "data-node-id": id,
    "aria-pressed": selectedIds.includes(id),
    "data-hovered": hoveredId === id,
    onClick: () => pick(id),
    onPointerEnter: () => hover(id),
    onPointerLeave: () => hover(null),
    onFocus: () => hover(id),
    onBlur: () => hover(null),
  });

  const status = error
    ? "error"
    : !projection
      ? "loading"
      : projection.proofs.length === 0
        ? "empty"
        : "default";
  let body: ReactNode;
  if (error)
    body = (
      <p className={styles.message} role="alert">
        {error}
      </p>
    );
  else if (!projection) body = <p className={styles.message}>Loading the case…</p>;
  else if (projection.proofs.length === 0)
    body = <p className={styles.message}>This case has no hypotheses or claims yet.</p>;
  else if (proof) {
    const { placed, height } = placeGroups(proof.groups);
    const from = HEAD + CARD / 2;
    body = (
      <>
        <header className={styles.header}>
          <button
            type="button"
            className={styles.back}
            data-proof-back
            onClick={() => {
              moved.current = true;
              cameFrom.current = proof.id;
              open(null);
            }}
          >
            All claims
          </button>
          <p className={styles.counts} aria-live="polite" data-testid="proof-summary">
            {summary(proof)}
          </p>
        </header>
        <ScrollArea axis="both" className={styles.scroll}>
          <div className={styles.tree} style={{ height }} data-testid="proof-tree">
            <div className={styles.subject} style={{ paddingTop: HEAD }}>
              <button
                {...nodeProps(proof.id)}
                className={styles.card}
                style={{ height: CARD }}
                data-tone={proof.kind}
                title={`${about(proof)}\n${proof.label}`}
              >
                <span className={styles.meta}>{about(proof)}</span>
                <span className={styles.words}>{proof.label}</span>
              </button>
            </div>
            <svg className={styles.links} width={LINKS} height={height} aria-hidden="true">
              {placed.flatMap(({ group, top }) =>
                group.evidence.map((evidence, at) => {
                  const to = top + HEAD + at * (CARD + GAP) + CARD / 2;
                  const half = LINKS / 2;
                  return (
                    <path
                      key={`${group.side} ${evidence.id}`}
                      d={`M0 ${from}C${half} ${from} ${half} ${to} ${LINKS} ${to}`}
                      data-tone={toneOf(group.side, evidence)}
                      data-tier={group.tier ?? "missing"}
                    />
                  );
                }),
              )}
            </svg>
            <div className={styles.evidence}>
              {placed.length === 0 && (
                <p className={styles.nothing} style={{ marginTop: HEAD, height: CARD }}>
                  Nothing in the case supports it or speaks against it.
                </p>
              )}
              {placed.map(({ group }) => (
                <section key={groupTitle(group)} aria-label={groupTitle(group)}>
                  <h3 className={styles.heading} style={{ height: HEAD }}>
                    {groupTitle(group)}
                  </h3>
                  <ul className={styles.list}>
                    {group.evidence.map((evidence) => {
                      const receipts = receiptWords(evidence);
                      return (
                        <li
                          key={evidence.id}
                          className={styles.row}
                          style={{ height: CARD, marginBottom: GAP }}
                          data-state={evidence.state}
                          data-tone={toneOf(group.side, evidence)}
                          data-testid="proof-evidence"
                        >
                          <button
                            {...nodeProps(evidence.id)}
                            className={classes(
                              styles.card,
                              evidence.state === "gap" && styles.broken,
                              isCitation(evidence) && styles.whole,
                            )}
                            title={evidence.label}
                          >
                            <span className={styles.meta}>
                              {KIND[evidence.kind]} · <b>{stateWord(evidence)}</b>
                            </span>
                            <span className={styles.words}>{evidence.label}</span>
                          </button>
                          {!isCitation(evidence) && (
                            <>
                              <span className={styles.join} aria-hidden="true" />
                              <button
                                type="button"
                                className={classes(
                                  styles.card,
                                  evidence.state === "gap" && styles.broken,
                                )}
                                data-receipts
                                disabled={evidence.receipts.length === 0}
                                onClick={() => select(evidence.receipts)}
                                title={receipts.detail}
                              >
                                <span className={styles.words}>{receipts.head}</span>
                                <span className={styles.detail}>{receipts.detail}</span>
                              </button>
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        </ScrollArea>
      </>
    );
  } else {
    const weak = projection.proofs.filter((p) => p.gaps > 0 || p.supports.total === 0).length;
    body = (
      <>
        <header className={styles.header}>
          <p className={styles.counts} data-testid="proof-summary">
            {count(projection.proofs.length, "hypothesis or claim", "hypotheses and claims")}
            {weak > 0 && ` · ${weak} with gaps`}
          </p>
        </header>
        <ScrollArea className={styles.scroll}>
          {sections(projection.proofs).map(({ title, proofs }) => (
            <section key={title} aria-label={title} className={styles.section}>
              <h3 className={styles.heading} style={{ height: HEAD }}>
                {title}
              </h3>
              <ul className={styles.list}>
                {proofs.map((each) => (
                  <li key={each.id}>
                    <button {...nodeProps(each.id)} className={styles.entry} title={each.label}>
                      <span className={styles.note}>{noteName(each)}</span>
                      <span className={styles.name}>{each.label}</span>
                      <span
                        className={styles.tally}
                        data-weak={each.gaps > 0 || each.supports.total === 0}
                      >
                        {summary(each)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </ScrollArea>
      </>
    );
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: a named region of the panel, not a form's fieldset.
    <div
      ref={root}
      role="group"
      aria-label="Proof"
      aria-busy={status === "loading"}
      className={classes(styles.root, className)}
      data-testid="proof-view"
      data-state={status}
    >
      {body}
    </div>
  );
}
