import type { ColorToken } from "@burn/tokens";
import type { ComponentPropsWithoutRef } from "react";
import { Swatch } from "../../atoms/Swatch";
import { Text } from "../../atoms/Text";
import styles from "./ThemeOption.module.css";

export type ThemeOptionProps = Omit<ComponentPropsWithoutRef<"div">, "children"> & {
  /** The theme's id. The swatch strip carries it as `data-theme-scope`. */
  themeId: string;
  name: string;
  polarity: "dark" | "light";
  /** The colours to sample, in order. They are read from the theme in scope on the strip. */
  swatches: ColorToken[];
  /** The theme in use. */
  selected?: boolean;
};

/**
 * A row in the theme picker: swatch strip, name and polarity. An option in the picker's listbox;
 * the picker moves focus between rows and supplies each theme's colours to its
 * `[data-theme-scope]`, since ui does not know the themes.
 */
export function ThemeOption({
  themeId,
  name,
  polarity,
  swatches,
  selected = false,
  className,
  ...props
}: ThemeOptionProps) {
  const classes = className ? `${styles.root} ${className}` : styles.root;
  return (
    <div
      role="option"
      aria-selected={selected}
      data-testid="theme-option"
      data-theme-id={themeId}
      // Focusable, not tabbable: the picker moves focus between rows itself.
      tabIndex={-1}
      {...props}
      className={classes}
    >
      <span className={styles.strip} data-theme-scope={themeId} aria-hidden="true">
        {swatches.map((token) => (
          <Swatch key={token} token={token} size="sm" />
        ))}
      </span>
      <Text size="sm" truncate className={styles.name}>
        {name}
      </Text>
      <Text size="xs" tone="muted">
        {polarity === "dark" ? "Dark" : "Light"}
      </Text>
    </div>
  );
}
