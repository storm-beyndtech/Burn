import { useId, useState } from "react";
import { Callout } from "../../molecules/Callout";
import { EmptyState } from "../../molecules/EmptyState";
import { ErrorState } from "../../molecules/ErrorState";
import { LoadingState } from "../../molecules/LoadingState";
import { ReceiptChip, type ReceiptChipProps } from "../../molecules/ReceiptChip";
import { SectionHeader } from "../../molecules/SectionHeader";
import styles from "./ReceiptsSection.module.css";

export type Receipt = {
  /** An observation's ID, a transaction signature, a web address or a file's path. */
  id: string;
  type: ReceiptChipProps["sourceType"];
  /** Cited, and not there. */
  missing?: boolean;
};

export type ReceiptsSectionProps = {
  /** In the order they are cited; a missing one keeps its place. */
  receipts: readonly Receipt[];
  onOpen: (receipt: Receipt) => void;
  loading?: boolean;
  /** Why the receipts couldn't be read, word for word. */
  error?: string;
  /** Tries again after an error. Leave it out when trying again can't help. */
  onRetry?: () => void;
  className?: string;
};

function Receipts({ receipts, onOpen }: Pick<ReceiptsSectionProps, "receipts" | "onOpen">) {
  const missing = receipts.filter((receipt) => receipt.missing).length;
  return (
    <>
      {missing > 0 && (
        <Callout
          tone="missing"
          title={missing === 1 ? "1 receipt is missing" : `${missing} receipts are missing`}
        >
          {missing === 1
            ? "It is cited, but it isn't in the case. What it should prove isn't proved yet."
            : "They are cited, but they aren't in the case. What they should prove isn't proved yet."}
        </Callout>
      )}
      <ul className={styles.list}>
        {receipts.map((receipt, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: one source can be cited twice
          <li key={index} className={styles.item}>
            <ReceiptChip
              sourceId={receipt.id}
              sourceType={receipt.type}
              missing={receipt.missing ?? false}
              onOpen={() => onOpen(receipt)}
            />
          </li>
        ))}
      </ul>
    </>
  );
}

/** What backs the selection. A missing receipt is a gap in its place, and is counted out loud. */
export function ReceiptsSection({
  receipts,
  onOpen,
  loading = false,
  error,
  onRetry,
  className,
}: ReceiptsSectionProps) {
  const [collapsed, setCollapsed] = useState(false);
  const bodyId = useId();
  const listed = error === undefined && !loading;

  let body = <Receipts receipts={receipts} onOpen={onOpen} />;
  if (error !== undefined) {
    body = (
      <ErrorState
        title="The receipts couldn't be read"
        detail={error}
        {...(onRetry && { onRetry })}
      />
    );
  } else if (loading) {
    body = <LoadingState rows={3} label="Loading receipts" />;
  } else if (receipts.length === 0) {
    body = <EmptyState icon="receipt" title="No receipts" body="Nothing here backs this yet." />;
  }

  return (
    <section
      data-testid="receipts-section"
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <SectionHeader
        title="Receipts"
        {...(listed && { count: receipts.length })}
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        controls={bodyId}
      />
      <div id={bodyId} className={styles.body} hidden={collapsed}>
        {body}
      </div>
    </section>
  );
}
