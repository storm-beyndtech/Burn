import { fileGlyph } from "@burn/icons";
import { Icon } from "../Icon";
import styles from "./FileIcon.module.css";

export type FileIconProps = {
  /** The path in the case: its ending says what kind of file it is. */
  path: string;
  kind: "file" | "folder";
  /** A folder whose files show. */
  open?: boolean;
  /** 14 or 16px: `--icon-sm`, `--icon-md`. */
  size?: "sm" | "md";
};

/** The glyph for a file or a folder. Always beside its name, so it is never read out. */
export function FileIcon({ path, kind, open = false, size = "sm" }: FileIconProps) {
  const folder = open ? "folder-open" : "folder";
  return (
    <span data-testid="file-icon" className={styles.root}>
      <Icon name={kind === "folder" ? folder : fileGlyph(path)} size={size} />
    </span>
  );
}
