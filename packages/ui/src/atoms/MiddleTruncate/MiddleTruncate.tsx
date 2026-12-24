import type { ComponentProps } from "react";
import { VisuallyHidden } from "../VisuallyHidden";
import styles from "./MiddleTruncate.module.css";

export type MiddleTruncateProps = Omit<ComponentProps<"span">, "children"> & {
  /** The whole value: an address, a signature or an ID. */
  value: string;
  /** How many characters to show before the ellipsis. */
  head?: number;
  /** How many characters to show after it. */
  tail?: number;
};

/**
 * Shortens the middle of a value on screen only: the page still holds all of it, so copying and
 * screen readers get the whole value. It takes a ref and span attributes, so a Tooltip can wrap it.
 */
export function MiddleTruncate({
  value,
  head = 4,
  tail = 4,
  className,
  ...props
}: MiddleTruncateProps) {
  // By code point, so an emoji in a file name is never cut in half.
  const characters = Array.from(value);
  const end = characters.length - tail;
  // One character hidden behind an ellipsis saves no room.
  const shortened = end - head > 1;
  return (
    <span
      data-testid="middle-truncate"
      {...props}
      data-shortened={shortened ? "" : undefined}
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      {shortened ? (
        <>
          {characters.slice(0, head).join("")}
          <VisuallyHidden>{characters.slice(head, end).join("")}</VisuallyHidden>
          <span className={styles.tail}>{characters.slice(end).join("")}</span>
        </>
      ) : (
        value
      )}
    </span>
  );
}
