import { VisuallyHidden } from "../VisuallyHidden";
import styles from "./EvidenceTag.module.css";

export type EvidenceKind = "observed" | "derived" | "hypothesis";

export type EvidenceTagProps = {
  /** Read from the chain, worked out from what was read, or a guess to test. */
  kind: EvidenceKind;
  /** Only the letter; the word is still read out. */
  compact?: boolean;
  className?: string;
};

const words: Record<EvidenceKind, string> = {
  observed: "Observed",
  derived: "Derived",
  hypothesis: "Hypothesis",
};

/** How a claim is known: a letter in its tier's colour, with the word beside it. */
export function EvidenceTag({ kind, compact = false, className }: EvidenceTagProps) {
  const word = words[kind];
  return (
    <span
      data-testid="evidence-tag"
      data-kind={kind}
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <span className={styles.letter} aria-hidden="true">
        {word[0]}
      </span>
      {compact ? <VisuallyHidden>{word}</VisuallyHidden> : word}
    </span>
  );
}
