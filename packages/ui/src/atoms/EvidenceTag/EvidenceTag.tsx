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

/** How a claim is known: its tier's word, or only the letter, in the tier's light and line. */
export function EvidenceTag({ kind, compact = false, className }: EvidenceTagProps) {
  const word = words[kind];
  return (
    <span
      data-testid="evidence-tag"
      data-kind={kind}
      className={[styles.root, compact && styles.compact, className].filter(Boolean).join(" ")}
    >
      {compact ? (
        <>
          <span aria-hidden="true">{word[0]}</span>
          <VisuallyHidden>{word}</VisuallyHidden>
        </>
      ) : (
        word
      )}
    </span>
  );
}
