import { Confidence, type StatedConfidence } from "../../atoms/Confidence";
import { type EvidenceKind, EvidenceTag } from "../../atoms/EvidenceTag";
import { Text } from "../../atoms/Text";
import { ReceiptChip, type ReceiptChipProps } from "../ReceiptChip";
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
  tier: EvidenceKind;
  /** From 0 to 1, or the case's word; null when it doesn't say. */
  confidence: StatedConfidence | null;
  /** What it rests on, in the order it is cited. None at all is a gap, and shows as one. */
  receipts: readonly ClaimReceipt[];
  /** Opens the claim where the case makes it. */
  onOpen: () => void;
  onOpenReceipt: (receipt: ClaimReceipt) => void;
  className?: string;
};

/** One claim with how it is known, how sure it is, and what backs it, or that nothing does. */
export function ClaimRow({
  text,
  tier,
  confidence,
  receipts,
  onOpen,
  onOpenReceipt,
  className,
}: ClaimRowProps) {
  const gap = receipts.length === 0 || receipts.some((receipt) => receipt.missing);
  return (
    <div
      data-testid="claim-row"
      data-tier={tier}
      data-gap={gap ? "" : undefined}
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <button type="button" className={styles.claim} onClick={onOpen}>
        <EvidenceTag kind={tier} compact className={styles.tier as string} />
        <Text size="md" className={styles.text as string}>
          {text}
        </Text>
        <Confidence value={confidence} className={styles.confidence as string} />
      </button>
      {receipts.length === 0 ? (
        <Text size="sm" tone="danger" className={styles.none as string}>
          No receipt. Nothing in the case backs this yet.
        </Text>
      ) : (
        <ul className={styles.receipts} aria-label="Receipts">
          {receipts.map((receipt, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: one source can be cited twice
            <li key={index} className={styles.receipt}>
              <ReceiptChip
                sourceId={receipt.id}
                sourceType={receipt.type}
                missing={receipt.missing ?? false}
                onOpen={() => onOpenReceipt(receipt)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
