import { glyphFor, type IconName } from "@burn/icons";
import { sizes } from "@burn/tokens";
import styles from "./Icon.module.css";

export type IconProps = {
  /** A role from the icon registry, never a glyph. */
  name: IconName;
  /** 14, 16, 20 or 24px: `--icon-sm`, `--icon-md`, `--icon-lg`, `--icon-activity`. */
  size?: "sm" | "md" | "lg" | "activity";
  tone?: "default" | "active" | "faint" | "accent" | "danger" | "warning" | "success" | "info";
  /** Names an icon that carries meaning. Omitted, the icon is decorative and hidden. */
  label?: string;
  className?: string;
};

const pixels = {
  sm: Number.parseFloat(sizes.iconSm),
  md: Number.parseFloat(sizes.iconMd),
  lg: Number.parseFloat(sizes.iconLg),
  activity: Number.parseFloat(sizes.iconActivity),
} as const;

/** Draws a UI icon through the registry (06-icons). The only way to draw one. */
export function Icon({ name, size = "md", tone = "default", label, className }: IconProps) {
  const Glyph = glyphFor(name);
  const classes = [styles.root, styles[size], styles[tone], className].filter(Boolean).join(" ");
  return (
    <span
      data-testid="icon"
      data-icon={name}
      className={classes}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <Glyph size={pixels[size]} />
    </span>
  );
}
