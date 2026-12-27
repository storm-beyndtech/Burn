import { useId, useState } from "react";
import { Button } from "../../atoms/Button";
import { Text } from "../../atoms/Text";
import { ErrorState } from "../../molecules/ErrorState";
import { LoadingState } from "../../molecules/LoadingState";
import { ReceiptChip, type ReceiptChipProps } from "../../molecules/ReceiptChip";
import { SectionHeader } from "../../molecules/SectionHeader";
import { useCapped } from "../useCapped";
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
  title?: string;
  className?: string;
};

const CAP = 8;

function Receipts({ receipts, onOpen }: Pick<ReceiptsSectionProps, "receipts" | "onOpen">) {
  const missing = receipts.filter((receipt) => receipt.missing).length;
  const { shown, left, next, more } = useCapped(receipts, CAP);
  return (
    <>
      {missing > 0 && (
        <Text as="p" size="md" tone="danger" className={styles.gap as string}>
          {missing === 1
            ? "1 is cited but isn't in the case"
            : `${missing} are cited but aren't in the case`}
        </Text>
      )}
      <ul className={styles.list}>
        {shown.map((receipt, index) => (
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
      {left > 0 && (
        <Button variant="ghost" onClick={more} className={styles.more as string}>
          {`Show ${next} more`}
        </Button>
      )}
    </>
  );
}

/** What backs the selection. A missing receipt is a gap in its place, and is counted out loud. No receipts, nothing drawn. */
export function ReceiptsSection({
  receipts,
  onOpen,
  loading = false,
  error,
  onRetry,
  title = "Receipts",
  className,
}: ReceiptsSectionProps) {
  const [collapsed, setCollapsed] = useState(false);
  const bodyId = useId();
  const listed = error === undefined && !loading;

  if (listed && receipts.length === 0) return null;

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
  }

  return (
    <section
      data-testid="receipts-section"
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <SectionHeader
        title={title}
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
