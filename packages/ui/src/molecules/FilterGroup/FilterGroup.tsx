import type { ColorToken } from "@burn/tokens";
import { Badge } from "../../atoms/Badge";
import { Icon } from "../../atoms/Icon";
import { Swatch } from "../../atoms/Swatch";
import styles from "./FilterGroup.module.css";

export type FilterOption = {
  value: string;
  label: string;
  /** How many items have this value. At 0 there is nothing to keep, so the option is disabled. */
  count: number;
  /** The colour the view draws this value in. */
  token?: ColorToken;
};

export type FilterGroupProps = {
  title: string;
  options: readonly FilterOption[];
  /** The values that are on. */
  selected: readonly string[];
  /** The values on after a change, in the options' order. */
  onChange: (selected: string[]) => void;
  className?: string;
};

/** A titled list of checkable values with counts and swatches: node kinds, edge kinds, tiers. */
export function FilterGroup({ title, options, selected, onChange, className }: FilterGroupProps) {
  const on = new Set(selected);

  const toggle = (value: string) => {
    const next = new Set(on);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    onChange(options.map((option) => option.value).filter((item) => next.has(item)));
  };

  return (
    <fieldset
      data-testid="filter-group"
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <legend className={styles.title}>{title}</legend>
      {options.length === 0 ? (
        <p className={styles.empty}>Nothing to filter yet</p>
      ) : (
        options.map((option) => {
          const checked = on.has(option.value);
          const disabled = option.count === 0;
          return (
            <label
              key={option.value}
              className={styles.option}
              data-checked={checked ? "" : undefined}
              data-disabled={disabled ? "" : undefined}
            >
              <input
                type="checkbox"
                className={styles.input}
                checked={checked}
                disabled={disabled}
                onChange={() => toggle(option.value)}
              />
              <span className={styles.box} aria-hidden="true">
                {checked && <Icon name="check" size="sm" />}
              </span>
              {option.token && <Swatch token={option.token} shape="circle" size="sm" />}
              <span className={styles.label}>{option.label}</span>
              <Badge>{option.count}</Badge>
            </label>
          );
        })
      )}
    </fieldset>
  );
}
