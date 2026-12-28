import type { IconName } from "@burn/icons";
import type { ComponentPropsWithRef } from "react";
import { FileIcon } from "../../atoms/FileIcon";
import { Icon } from "../../atoms/Icon";
import { Kbd } from "../../atoms/Kbd";
import styles from "./CommandItem.module.css";

export type CommandItemProps = Omit<ComponentPropsWithRef<"div">, "children" | "title"> & {
  title: string;
  /** The letters of the title that were typed, by their place in it. */
  marks?: readonly number[];
  icon?: IconName;
  /** For a file: its path, which says what its glyph is. */
  path?: string;
  /** What kind of command it is, or the folder a file is in. */
  category?: string;
  /** The keys that do the same. */
  kbd?: readonly string[];
};

/** The title in runs of typed and other letters. */
function runs(title: string, marks: readonly number[]) {
  const typed = new Set(marks);
  const out: { text: string; at: number; typed: boolean }[] = [];
  for (let at = 0; at < title.length; at += 1) {
    const last = out.at(-1);
    if (last && last.typed === typed.has(at)) last.text += title[at];
    else out.push({ text: title[at] as string, at, typed: typed.has(at) });
  }
  return out;
}

/** One row of the palette: a command, or a file. The list around it has the keys. */
export function CommandItem({
  title,
  marks = [],
  icon,
  path,
  category,
  kbd,
  className,
  ...props
}: CommandItemProps) {
  return (
    <div
      data-testid="command-item"
      {...props}
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <span className={styles.icon}>
        {path !== undefined ? (
          <FileIcon path={path} kind="file" />
        ) : (
          icon && <Icon name={icon} size="md" />
        )}
      </span>
      <span className={styles.title} title={title}>
        {runs(title, marks).map(({ text, at, typed }) =>
          typed ? (
            <b key={at} className={styles.typed}>
              {text}
            </b>
          ) : (
            text
          ),
        )}
      </span>
      {category !== undefined && (
        <span className={styles.category} title={category}>
          {category}
        </span>
      )}
      {kbd && <Kbd keys={kbd} />}
    </div>
  );
}
