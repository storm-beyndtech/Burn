import type { IconName } from "@burn/icons";
import { Icon } from "../../atoms/Icon";
import { MiddleTruncate } from "../../atoms/MiddleTruncate";
import { Mono } from "../../atoms/Mono";
import { Tooltip } from "../../atoms/Tooltip";
import { VisuallyHidden } from "../../atoms/VisuallyHidden";
import styles from "./ReceiptChip.module.css";

export type ReceiptChipProps = {
  /** An observation's ID, a transaction signature, a web address or a file's path. */
  sourceId: string;
  sourceType: "obs" | "tx" | "url" | "file";
  /** Cited, and not there. */
  missing?: boolean;
  /** Opens the receipt; for a missing one, whatever shows where it is cited. */
  onOpen: () => void;
  className?: string;
};

type Kind = { icon: IconName; word: string; head: number; tail: number };

// Signatures take the 4 + 4 of 08-guardrails. The rest keep the end that tells them apart: a web
// address its site, a file its name.
const kinds: Record<ReceiptChipProps["sourceType"], Kind> = {
  obs: { icon: "observation", word: "observation", head: 12, tail: 6 },
  tx: { icon: "transaction", word: "transaction", head: 4, tail: 4 },
  url: { icon: "external-link", word: "link", head: 20, tail: 8 },
  file: { icon: "receipt", word: "file", head: 8, tail: 20 },
};

/** A source, to open. A missing one is dashed, in the danger tone, and can still be pressed. */
export function ReceiptChip({
  sourceId,
  sourceType,
  missing = false,
  onOpen,
  className,
}: ReceiptChipProps) {
  const { icon, word, head, tail } = kinds[sourceType];
  return (
    <Tooltip
      content={
        <span className={styles.full}>
          {missing && "Missing: "}
          <Mono size="sm">{sourceId}</Mono>
        </span>
      }
    >
      <button
        type="button"
        data-testid="receipt-chip"
        data-missing={missing ? "" : undefined}
        className={[styles.root, className].filter(Boolean).join(" ")}
        onClick={onOpen}
      >
        <Icon name={icon} size="sm" className={styles.icon as string} />
        <VisuallyHidden>{`${missing ? "Missing " : ""}${word} `}</VisuallyHidden>
        <Mono size="sm" tone={missing ? "danger" : "default"}>
          <MiddleTruncate value={sourceId} head={head} tail={tail} />
        </Mono>
      </button>
    </Tooltip>
  );
}
