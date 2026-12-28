import type { IconName } from "@burn/icons";
import type { ChangeEvent, KeyboardEvent, Ref } from "react";
import { Icon } from "../Icon";
import styles from "./TextInput.module.css";

export type TextInputProps = {
  value: string;
  onChange: (value: string, event: ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  size?: "sm" | "md";
  /** An icon inside the field, before the text. */
  iconStart?: IconName;
  /** The value doesn't parse or isn't allowed: the field says so with `aria-invalid`. */
  invalid?: boolean;
  disabled?: boolean;
  /** The field's accessible name, when no visible `<label>` points at it. */
  "aria-label"?: string;
  "aria-describedby"?: string;
  id?: string;
  /** The field itself, to give it the focus. */
  ref?: Ref<HTMLInputElement>;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  className?: string;
};

/**
 * A single-line input, ported from the replay's note field (`.ws-note__text`): a sunken field
 * with a hairline, whose focus brings the strong line and the ember edge.
 */
export function TextInput({
  value,
  onChange,
  placeholder,
  size = "md",
  iconStart,
  invalid = false,
  disabled = false,
  className,
  ...aria
}: TextInputProps) {
  const classes = [styles.root, styles[size], className].filter(Boolean).join(" ");
  return (
    <span
      className={classes}
      data-invalid={invalid || undefined}
      data-disabled={disabled || undefined}
    >
      {iconStart && (
        <Icon name={iconStart} size="sm" tone="faint" className={styles.icon as string} />
      )}
      <input
        data-testid="text-input"
        type="text"
        className={styles.input}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        spellCheck={false}
        autoComplete="off"
        onChange={(event) => onChange(event.target.value, event)}
        {...aria}
      />
    </span>
  );
}
