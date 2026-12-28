import { type KeyboardEvent, type Ref, useImperativeHandle, useRef } from "react";
import { IconButton } from "../../atoms/IconButton";
import { Kbd } from "../../atoms/Kbd";
import { TextInput } from "../../atoms/TextInput";
import styles from "./SearchField.module.css";

export type SearchFieldProps = {
  value: string;
  onChange: (value: string) => void;
  /** What it searches: the field's accessible name, and its placeholder. */
  label: string;
  /** The keys that come here, shown while the field is empty. */
  kbd?: readonly string[];
  /** What was typed can't be searched for. */
  invalid?: boolean;
  /** Keys the field has no use for: Enter, or the arrows into the results. */
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  ref?: Ref<HTMLInputElement>;
  className?: string;
};

/** A field to search with. Escape empties it, and so does the button at its end. */
export function SearchField({
  value,
  onChange,
  label,
  kbd,
  invalid = false,
  onKeyDown,
  ref,
  className,
}: SearchFieldProps) {
  const field = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => field.current as HTMLInputElement);
  const clear = () => {
    onChange("");
    field.current?.focus();
  };
  return (
    <search
      data-testid="search-field"
      data-keys={(kbd && value === "") || undefined}
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <TextInput
        ref={field}
        iconStart="search"
        value={value}
        placeholder={label}
        aria-label={label}
        invalid={invalid}
        className={styles.field as string}
        onChange={(next) => onChange(next)}
        onKeyDown={(event) => {
          // With nothing to empty, Escape is for what is around the field.
          if (event.key === "Escape" && value !== "") {
            event.preventDefault();
            event.stopPropagation();
            clear();
          } else onKeyDown?.(event);
        }}
      />
      {value !== "" ? (
        <span className={styles.end}>
          <IconButton size="sm" icon="close" label="Clear" onClick={clear} />
        </span>
      ) : (
        kbd && (
          <span className={styles.end} data-hint>
            <Kbd keys={kbd} />
          </span>
        )
      )}
    </search>
  );
}
