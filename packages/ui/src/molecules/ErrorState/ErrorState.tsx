import { motion } from "@burn/tokens";
import { useEffect, useState } from "react";
import { Button } from "../../atoms/Button";
import { Icon } from "../../atoms/Icon";
import { Mono } from "../../atoms/Mono";
import { Text } from "../../atoms/Text";
import styles from "./ErrorState.module.css";

export type ErrorStateProps = {
  /** What went wrong, in plain words. */
  title: string;
  /** The error itself, word for word, to copy into a report. */
  detail?: string;
  /** Tries again. Leave it out when trying again can't help. */
  onRetry?: () => void;
  className?: string;
};

const feedback = Number.parseFloat(motion.feedbackDuration);

function Copy({ text }: { text: string }) {
  const [said, setSaid] = useState<"Copied" | "Couldn't copy">();
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(undefined), feedback);
    return () => clearTimeout(timer);
  }, [said]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setSaid("Copied");
    } catch {
      setSaid("Couldn't copy");
    }
  };
  return (
    <Button
      variant="ghost"
      size="sm"
      iconStart={said === "Copied" ? "check" : "copy"}
      onClick={copy}
    >
      {said ?? "Copy error"}
    </Button>
  );
}

/** What a pane says when it failed: what happened, the error to copy, and a way to try again. */
export function ErrorState({ title, detail, onRetry, className }: ErrorStateProps) {
  return (
    <div
      data-testid="error-state"
      role="alert"
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <Icon name="error" tone="danger" />
      <div className={styles.words}>
        <Text as="p" size="md">
          {title}
        </Text>
        {detail && (
          <Mono size="sm" tone="muted" className={styles.detail as string}>
            {detail}
          </Mono>
        )}
        {(onRetry || detail) && (
          <div className={styles.actions}>
            {onRetry && (
              <Button variant="secondary" size="sm" iconStart="refresh" onClick={onRetry}>
                Try again
              </Button>
            )}
            {detail && <Copy text={detail} />}
          </div>
        )}
      </div>
    </div>
  );
}
