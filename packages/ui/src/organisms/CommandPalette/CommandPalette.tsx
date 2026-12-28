import type { IconName } from "@burn/icons";
import * as Dialog from "@radix-ui/react-dialog";
import { Command } from "cmdk";
import { useEffect, useRef, useState } from "react";
import { Text } from "../../atoms/Text";
import { VisuallyHidden } from "../../atoms/VisuallyHidden";
import { CommandItem } from "../../molecules/CommandItem";
import styles from "./CommandPalette.module.css";

export type PaletteItem = {
  /** Unique in the list, and what is picked. */
  id: string;
  title: string;
  marks?: readonly number[];
  icon?: IconName;
  /** For a file: its path. */
  path?: string;
  category?: string;
  kbd?: readonly string[];
};

export type PaletteGroup = {
  /** What its items have in common, over them. */
  heading?: string;
  items: readonly PaletteItem[];
};

export type CommandPaletteProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What it is for: the name of the dialog, of its field and of its list. */
  label: string;
  placeholder: string;
  query: string;
  onQueryChange: (query: string) => void;
  /** What there is for the query, the best first. Whoever opens it does the finding. */
  groups: readonly PaletteGroup[];
  /** Called once the palette has gone and the focus is back where it was. */
  onPick: (id: string) => void;
  /** Said in place of the list: nothing found, still reading, or why it can't. */
  note?: string;
};

/**
 * Type a few letters, press Enter. The first item is always the one Enter picks, until the arrows
 * say another. It comes over the workspace and takes nothing from it: a pick, Escape or a press
 * outside, and it is gone.
 */
export function CommandPalette({
  open,
  onOpenChange,
  label,
  placeholder,
  query,
  onQueryChange,
  groups,
  onPick,
  note,
}: CommandPaletteProps) {
  const first = groups.find(({ items }) => items.length > 0)?.items[0]?.id ?? "";
  const [at, setAt] = useState(first);
  const list = useRef<HTMLDivElement>(null);
  const before = useRef<HTMLElement | null>(null);
  const picked = useRef<string | undefined>(undefined);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new query starts again from the first.
  useEffect(() => {
    setAt(first);
    if (list.current) list.current.scrollTop = 0;
  }, [first, query, label]);
  const pick = (id: string) => {
    picked.current = id;
    onOpenChange(false);
  };
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.around} />
        <Dialog.Content
          className={styles.root}
          data-testid="command-palette"
          aria-describedby={undefined}
          onOpenAutoFocus={() => {
            before.current = document.activeElement as HTMLElement | null;
            picked.current = undefined;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            before.current?.focus();
            if (picked.current !== undefined) onPick(picked.current);
          }}
        >
          <VisuallyHidden>
            <Dialog.Title>{label}</Dialog.Title>
          </VisuallyHidden>
          {/* Its own Ctrl+K and Ctrl+P would move the choice: here they are the palette's keys. */}
          <Command
            label={label}
            shouldFilter={false}
            vimBindings={false}
            loop
            value={at}
            onValueChange={setAt}
          >
            <Command.Input
              className={styles.field}
              value={query}
              onValueChange={onQueryChange}
              placeholder={placeholder}
              spellCheck={false}
            />
            <Command.List ref={list} label={label} className={styles.list}>
              {groups.map(({ heading, items }) =>
                items.length === 0 ? null : (
                  <Command.Group key={heading ?? ""} heading={heading} className={styles.group}>
                    {items.map(({ id, ...item }) => (
                      <Command.Item key={id} value={id} onSelect={() => pick(id)} asChild>
                        <CommandItem {...item} />
                      </Command.Item>
                    ))}
                  </Command.Group>
                ),
              )}
            </Command.List>
            <div role="status" className={note === undefined ? undefined : styles.note}>
              {note !== undefined && (
                <Text size="md" tone="muted">
                  {note}
                </Text>
              )}
            </div>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
