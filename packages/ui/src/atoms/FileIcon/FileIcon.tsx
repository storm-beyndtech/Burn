import { fileLook, glyphFor, seti } from "@burn/icons";
import { sizes } from "@burn/tokens";
import { Icon } from "../Icon";
import styles from "./FileIcon.module.css";

export type FileIconProps = {
  /** The path in the case: its name says what kind of file it is. */
  path: string;
  kind: "file" | "folder";
  /** A folder whose files show. */
  open?: boolean;
  /** 14 or 16px: `--icon-sm`, `--icon-md`. */
  size?: "sm" | "md";
};

const px = { sm: Number.parseFloat(sizes.iconSm), md: Number.parseFloat(sizes.iconMd) };
const Receipt = glyphFor("receipt");

/**
 * The glyph for a file, in the colour of its kind, or for a folder. Always beside its name, so it is
 * never read out.
 */
export function FileIcon({ path, kind, open = false, size = "md" }: FileIconProps) {
  if (kind === "folder") {
    return (
      <span data-testid="file-icon" data-glyph="folder" className={styles.root}>
        <Icon name={open ? "folder-open" : "folder"} size={size} />
      </span>
    );
  }
  const { glyph, hue } = fileLook(path);
  return (
    <span
      data-testid="file-icon"
      data-glyph={glyph}
      data-hue={hue}
      className={styles.root}
      aria-hidden="true"
    >
      {glyph === "receipt" ? (
        <Receipt size={px[size]} />
      ) : (
        // The shapes keep a wide margin in their square: this is as large as an editor draws them.
        <svg
          width={px[size]}
          height={px[size]}
          viewBox="90 90 820 820"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d={seti[glyph]} />
        </svg>
      )}
    </span>
  );
}
