import { Confidence, type StatedConfidence } from "../../atoms/Confidence";
import type { EvidenceKind } from "../../atoms/EvidenceTag";
import { Mono } from "../../atoms/Mono";
import { Text } from "../../atoms/Text";
import { VisuallyHidden } from "../../atoms/VisuallyHidden";
import type { ReceiptChipProps } from "../ReceiptChip";
import styles from "./ClaimRow.module.css";

export type ClaimReceipt = {
  /** An observation's ID, a transaction signature, a web address or a file's path. */
  id: string;
  type: ReceiptChipProps["sourceType"];
  /** Cited, and not there. */
  missing?: boolean;
};

export type ClaimRowProps = {
  /** The claim, in the case's own words. */
  text: string;
  /** What the case calls it: `OBS-014`. Left out when it has no name of its own. */
  name?: string;
  tier: EvidenceKind;
  /** From 0 to 1, or the case's word; null when it doesn't say. */
  confidence: StatedConfidence | null;
  /** What it rests on. None at all is a gap, and says so. */
  receipts: readonly ClaimReceipt[];
  /** The list it is in says already that none of its claims has a receipt. */
  gapSaid?: boolean;
  /** Opens the claim, where its receipts are. */
  onOpen: () => void;
  className?: string;
};

/** One claim: its words, then one quiet line for its name, how sure it is and what it rests on. */
export function ClaimRow({
  text,
  name,
  tier,
  confidence,
  receipts,
  gapSaid = false,
  onOpen,
  className,
}: ClaimRowProps) {
  const missing = receipts.filter((receipt) => receipt.missing).length;
  const gap = receipts.length === 0 || missing > 0;
  return (
    <button
      type="button"
      data-testid="claim-row"
      data-tier={tier}
      data-gap={gap ? "" : undefined}
      className={[styles.root, className].filter(Boolean).join(" ")}
      onClick={onOpen}
    >
      <VisuallyHidden>{`${tier}: `}</VisuallyHidden>
      <Text size="md" className={styles.text as string}>
        {text}
      </Text>
      <span className={styles.rests}>
        {name !== undefined && (
          <Mono size="xs" tone="muted">
            {name}
          </Mono>
        )}
        {confidence !== null && <Confidence value={confidence} />}
        {!(gapSaid && receipts.length === 0) && (
          <span>
            {receipts.length === 0
              ? "no receipt"
              : `${receipts.length} ${receipts.length === 1 ? "receipt" : "receipts"}`}
          </span>
        )}
        {missing > 0 && <span className={styles.gap}>{`${missing} missing`}</span>}
      </span>
    </button>
  );
}
