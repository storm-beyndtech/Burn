import type { ReactNode } from "react";
import { IconButton } from "../../atoms/IconButton";
import { Text } from "../../atoms/Text";
import { CopyButton } from "../CopyableValue";
import styles from "./SubjectHeader.module.css";

export type SubjectHeaderProps = {
  /** What sort of thing it is: `Wallet`, `Transaction`. */
  kind: string;
  /** Its name, whole. A short one is large; a claim's own words are set to be read. */
  title: ReactNode;
  /** The title is a sentence: a claim, a hypothesis. */
  words?: boolean;
  /** The title is an address, a signature or a tool's name. */
  mono?: boolean;
  /** Its job, its tier, its result: one line of marks under the name. */
  marks?: ReactNode;
  /** Why, in the muted tone. */
  note?: ReactNode;
  /** Adds a copy button, which copies this. */
  copyValue?: string;
  /** Adds a button that opens the file it is written in. */
  onOpenFile?: () => void;
  /** Adds a close button. */
  onClose?: () => void;
  className?: string;
};

/** What a pane is about: the replay's drawer head, with one large name and air around it. */
export function SubjectHeader({
  kind,
  title,
  words = false,
  mono = false,
  marks,
  note,
  copyValue,
  onOpenFile,
  onClose,
  className,
}: SubjectHeaderProps) {
  return (
    <div
      data-testid="subject-header"
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <div className={styles.top}>
        <span className={styles.kind}>{kind}</span>
        <span className={styles.actions}>
          {copyValue !== undefined && <CopyButton value={copyValue} />}
          {onOpenFile && <IconButton icon="open-file" label="Open the file" onClick={onOpenFile} />}
          {onClose && <IconButton icon="close" label="Close" kbd={["Esc"]} onClick={onClose} />}
        </span>
      </div>
      <h2
        className={[styles.title, words && styles.words, mono && styles.mono]
          .filter(Boolean)
          .join(" ")}
      >
        {title}
      </h2>
      {marks && <div className={styles.marks}>{marks}</div>}
      {note && (
        <Text as="p" size="md" tone="muted" className={styles.note as string}>
          {note}
        </Text>
      )}
    </div>
  );
}
