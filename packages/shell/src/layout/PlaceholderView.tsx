import { ScrollArea, Text } from "@burn/ui";
import { useState } from "react";
import styles from "./PlaceholderView.module.css";

export interface PlaceholderViewProps {
  /** The view id, shown so tests and people can tell views apart. */
  id: string;
}

/** Stand-in view content until real views land. The counter gives state tests something to keep. */
export function PlaceholderView({ id }: PlaceholderViewProps) {
  const [count, setCount] = useState(0);
  return (
    <ScrollArea data-testid="placeholder-view" data-view-id={id}>
      <div className={styles.body}>
        <Text size="sm" tone="muted" as="p">
          {id}
        </Text>
        <button
          type="button"
          className={styles.counter}
          data-testid="placeholder-counter"
          onClick={() => setCount((value) => value + 1)}
        >
          <Text size="sm">Count: {count}</Text>
        </button>
      </div>
    </ScrollArea>
  );
}
