import { VisuallyHidden } from "../VisuallyHidden";
import styles from "./EvidenceTag.module.css";

export type EvidenceKind = "observed" | "derived" | "hypothesis";

export type EvidenceTagProps = {
  /** Read from the chain, worked out from what was read, or a guess to test. */
  kind: EvidenceKind;
  /** Only the mark; the word is still read out. */
  compact?: boolean;
  className?: string;
};

const words: Record<EvidenceKind, string> = {
  observed: "Observed",
  derived: "Derived",
  hypothesis: "Hypothesis",
};

/** How a claim is known: a mark that is full, half full or empty, and its word. */
export function EvidenceTag({ kind, compact = false, className }: EvidenceTagProps) {
  const word = words[kind];
  return (
    <span
      data-testid="evidence-tag"
      data-kind={kind}
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <span className={styles.mark} aria-hidden="true" />
      {compact ? <VisuallyHidden>{word}</VisuallyHidden> : word}
    </span>
  );
}
