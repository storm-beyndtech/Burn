import { MiddleTruncate, Mono, ScrollArea, Text } from "@burn/ui";
import { useState } from "react";
import { useScrollMemory, type ViewStateStore } from "../../layout/view-state";
import styles from "./Entities.module.css";
import type { MissingName } from "./list";

/** Places of a name before "more". */
const PLACES = 5;
/** An address or a signature, and not words. */
const KEY = /^\S{30,}$/;
const nameOf = (file: string) => file.slice(file.lastIndexOf("/") + 1);

type MissingProps = {
  items: readonly MissingName[];
  selected: ReadonlySet<string>;
  onPick: (id: string) => void;
  onOpenFile: (file: string, line: number) => void;
  placeKey: string;
  memory: ViewStateStore;
};

function Name({
  item,
  selected,
  onPick,
  onOpenFile,
}: Omit<MissingProps, "items" | "placeKey" | "memory"> & { item: MissingName }) {
  const [all, setAll] = useState(false);
  const { id, name, places } = item;
  const shown = all ? places : places.slice(0, PLACES);
  return (
    <li className={styles.missing}>
      <button
        type="button"
        className={styles.row}
        aria-current={selected.has(id) || undefined}
        title={name}
        onClick={() => onPick(id)}
      >
        {KEY.test(name) ? (
          <Mono size="sm" className={styles.address as string}>
            <MiddleTruncate value={name} head={6} tail={4} />
          </Mono>
        ) : (
          <span className={styles.name}>{name}</span>
        )}
      </button>
      {shown.map(({ file, line }) => (
        <button
          key={`${file}:${line}`}
          type="button"
          className={styles.place}
          title={`${file}, line ${line}`}
          onClick={() => onOpenFile(file, line)}
        >
          <span className={styles.file}>{nameOf(file)}</span>
          <span className={styles.end}>{line}</span>
        </button>
      ))}
      {!all && places.length > PLACES && (
        <button type="button" className={styles.place} onClick={() => setAll(true)}>
          {(places.length - PLACES).toLocaleString("en-US")} more
        </button>
      )}
    </li>
  );
}

/** Names nothing in the case has, each with where it is written, to go there and settle it. */
export function Missing({ items, placeKey, memory, ...rest }: MissingProps) {
  const viewport = useScrollMemory<HTMLDivElement>(placeKey, memory);
  return (
    <ScrollArea viewportRef={viewport} viewport={{ className: styles.view, tabIndex: -1 }}>
      <Text as="p" size="sm" tone="faint" className={styles.said as string}>
        In the notes, and nowhere in the case
      </Text>
      <ul className={styles.names} aria-label="Missing">
        {items.map((item) => (
          <Name key={item.id} item={item} {...rest} />
        ))}
      </ul>
    </ScrollArea>
  );
}
