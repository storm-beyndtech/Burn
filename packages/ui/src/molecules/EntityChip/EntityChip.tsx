import type { IconName } from "@burn/icons";
import { type EvidenceKind, EvidenceTag } from "../../atoms/EvidenceTag";
import { Icon } from "../../atoms/Icon";
import { Mono } from "../../atoms/Mono";
import { Text } from "../../atoms/Text";
import { Tooltip } from "../../atoms/Tooltip";
import { VisuallyHidden } from "../../atoms/VisuallyHidden";
import { Address, type AddressKind } from "../Address";
import styles from "./EntityChip.module.css";

export type EntityChipProps = {
  kind: AddressKind;
  /** The whole address or signature. */
  id: string;
  /** The name the case gives it, shown in place of the address. */
  label?: string;
  /** How the case knows about it. */
  evidence?: EvidenceKind;
  /** Unavailable: it stays focusable, so it can still be read, and does nothing. */
  disabled?: boolean;
  /** Opens it in a tab. */
  onOpen: () => void;
  className?: string;
};

const icons: Record<AddressKind, IconName> = {
  wallet: "wallet",
  token: "token",
  program: "program",
  tx: "transaction",
};

/** Something on the chain, to open. Its tooltip has the whole address, named or not. */
export function EntityChip({
  kind,
  id,
  label,
  evidence,
  disabled = false,
  onOpen,
  className,
}: EntityChipProps) {
  return (
    <Tooltip
      content={
        <span className={styles.full}>
          <Mono size="sm">{id}</Mono>
        </span>
      }
    >
      <button
        type="button"
        data-testid="entity-chip"
        data-kind={kind}
        aria-disabled={disabled || undefined}
        className={[styles.root, className].filter(Boolean).join(" ")}
        onClick={() => {
          if (!disabled) onOpen();
        }}
      >
        <Icon name={icons[kind]} size="sm" className={styles.icon as string} />
        <VisuallyHidden>{`${kind === "tx" ? "transaction" : kind} `}</VisuallyHidden>
        {label ? (
          <Text size="sm" truncate>
            {label}
          </Text>
        ) : (
          // The chip has the tooltip, so the address doesn't open a second one.
          <Address value={id} kind={kind} className={styles.address as string} />
        )}
        {evidence && (
          <>
            <VisuallyHidden>, </VisuallyHidden>
            <EvidenceTag kind={evidence} compact />
          </>
        )}
      </button>
    </Tooltip>
  );
}
