import type { ColorToken } from "@burn/tokens";
import { useId } from "react";
import { IconButton } from "../../atoms/IconButton";
import { Swatch } from "../../atoms/Swatch";
import { TextInput } from "../../atoms/TextInput";
import styles from "./ColorGroupRow.module.css";

export type ColorGroupRowProps = {
  /** The rule's query, for example `kind:wallet label:exit`. */
  query: string;
  /** The group's colour, from the group palette (`vizGroup1` to `vizGroup12`). */
  token: ColorToken;
  onChange: (query: string) => void;
  /** Earlier rules win, so moving a rule changes which colour a node takes. */
  onMove: (direction: "up" | "down") => void;
  onRemove: () => void;
  /** Why the query doesn't parse, from the view that reads it. Given, the row shows the error. */
  error?: string;
  className?: string;
};

/** One colour-group rule: its swatch, its query, move up or down, and delete. */
export function ColorGroupRow({
  query,
  token,
  onChange,
  onMove,
  onRemove,
  error,
  className,
}: ColorGroupRowProps) {
  const errorId = useId();
  return (
    <div
      data-testid="color-group-row"
      data-invalid={error ? "" : undefined}
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <div className={styles.row}>
        <Swatch token={token} shape="circle" size="sm" />
        <TextInput
          value={query}
          onChange={(value) => onChange(value)}
          size="sm"
          placeholder="kind:wallet label:exit"
          aria-label="Colour group query"
          invalid={Boolean(error)}
          {...(error && { "aria-describedby": errorId })}
          className={styles.query as string}
        />
        <IconButton icon="move-up" label="Move up" size="sm" onClick={() => onMove("up")} />
        <IconButton icon="move-down" label="Move down" size="sm" onClick={() => onMove("down")} />
        <IconButton icon="close" label="Remove colour group" size="sm" onClick={onRemove} />
      </div>
      {error && (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
