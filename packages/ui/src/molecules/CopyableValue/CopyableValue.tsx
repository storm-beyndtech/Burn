import { motion } from "@burn/tokens";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { IconButton } from "../../atoms/IconButton";
import { Mono } from "../../atoms/Mono";
import styles from "./CopyableValue.module.css";

export type CopyableValueProps = {
  /** What a press copies, whole. */
  value: string;
  /** What to show for it. The value in Mono when left out. */
  display?: ReactNode;
  className?: string;
};

const stays = Number.parseFloat(motion.feedbackDuration);

/** Copies a value whole, and says so in place, or that it couldn't. */
export function CopyButton({ value }: { value: string }) {
  const [said, setSaid] = useState<"Copied" | "Couldn't copy" | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Pressed twice, or gone before the clipboard answers: only the last press speaks.
  const press = useRef(0);
  useEffect(
    () => () => {
      press.current = -1;
      clearTimeout(timer.current);
    },
    [],
  );

  const copy = async () => {
    const own = ++press.current;
    let words: typeof said = "Copied";
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      words = "Couldn't copy";
    }
    if (own !== press.current) return;
    setSaid(words);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSaid(null), stays);
  };

  return (
    <span className={styles.copy}>
      <span
        role="status"
        className={styles.said}
        data-failed={said === "Couldn't copy" || undefined}
      >
        {said}
      </span>
      <IconButton
        size="sm"
        icon={said === "Copied" ? "check" : "copy"}
        label="Copy"
        onClick={copy}
      />
    </span>
  );
}

/** A value with a button that copies all of it. The button waits until the row is pointed at. */
export function CopyableValue({ value, display, className }: CopyableValueProps) {
  return (
    <span
      data-testid="copyable-value"
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <span className={styles.value}>{display ?? <Mono size="sm">{value}</Mono>}</span>
      <CopyButton value={value} />
    </span>
  );
}
