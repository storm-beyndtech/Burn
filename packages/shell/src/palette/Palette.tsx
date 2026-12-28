import { CommandPalette, type PaletteGroup, type PaletteItem } from "@burn/ui";
import { useEffect, useMemo, useState } from "react";
import type { ContextKeys } from "../context-keys";
import { type FileList, useEntries } from "../files/useEntries";
import type { Keybinding } from "../keybindings";
import type { Command } from "../registries/commands";
import type { OpenableItem } from "../registries/openers";
import { findCommands, listed } from "./commands";
import { fileFinder, fileItem, LIMIT } from "./files";

/** Every action (Ctrl+K), or the files of the case (Ctrl+P). */
export type PaletteMode = "commands" | "files";

export type PaletteProps = {
  /** What it is open for; null while it is closed. */
  mode: PaletteMode | null;
  onModeChange: (mode: PaletteMode | null) => void;
  commands: readonly Command[];
  bindings: readonly Keybinding[];
  context: ContextKeys;
  /** The open case's files; null while there is none. */
  files: FileList | null;
  /** The path of the file on screen, if one is. */
  shown: string | undefined;
  onOpenFile: (item: OpenableItem) => void;
};

const RECENT = 5;
/** The commands that also stand under the files found. */
const BESIDE = 4;

const latest = (id: string, before: readonly string[]) =>
  before[0] === id ? before : [id, ...before.filter((each) => each !== id)].slice(0, RECENT + 1);

const under = (heading: string, items: readonly PaletteItem[], as: string): PaletteGroup => ({
  heading,
  items: items.map((item) => ({ ...item, id: `${as}:${item.id}` })),
});

/** The palette over the workspace: finds a command or a file, and does it or opens it. */
export function Palette({
  mode,
  onModeChange,
  commands,
  bindings,
  context,
  files,
  shown,
  onOpenFile,
}: PaletteProps) {
  const [query, setQuery] = useState("");
  const [ran, setRan] = useState<readonly string[]>([]);
  const [seen, setSeen] = useState<readonly string[]>([]);
  const { entries, error } = useEntries(files);
  const finder = useMemo(() => entries && fileFinder(entries), [entries]);
  // However a file was opened, it is one of the last seen.
  useEffect(() => {
    if (shown !== undefined) setSeen((before) => latest(shown, before));
  }, [shown]);
  // It opens empty, for the one and for the other. What was typed is gone with the last time.
  const [last, setLast] = useState(mode);
  if (mode !== last) {
    setLast(mode);
    if (mode) setQuery("");
  }

  const { groups, note } = useMemo((): { groups: PaletteGroup[]; note?: string } => {
    if (!mode) return { groups: [] };
    const words = query.trim();
    const all = listed(commands, context, bindings);
    if (mode === "commands") {
      if (words !== "") {
        const found = findCommands(all, words);
        return {
          groups: [under("Commands", found, "command")],
          ...(found.length === 0 && { note: "No command is called that." }),
        };
      }
      const again = ran.flatMap((id) => all.filter((item) => item.id === id)).slice(0, RECENT);
      return {
        groups: [
          under("Used last", again, "command"),
          under(
            "All commands",
            all.filter((item) => !again.includes(item)),
            "command",
          ),
        ],
      };
    }
    const also = words === "" ? [] : findCommands(all, words).slice(0, BESIDE);
    const beside = under("Commands", also, "command");
    if (!finder) {
      const why =
        error === undefined ? "Reading the case…" : `The files couldn't be listed: ${error}`;
      return { groups: [beside], note: why };
    }
    if (words !== "") {
      const found = finder.find(words);
      return {
        groups: [under("Files", found, "file"), beside],
        ...(found.length + also.length === 0 && { note: "No file is called that." }),
      };
    }
    // The file on screen is the one place nobody asks to go to.
    const again = seen.filter((path) => path !== shown && finder.paths.includes(path));
    const rest = finder.paths.filter((path) => !again.includes(path)).slice(0, LIMIT);
    return {
      groups: [
        under(
          "Opened last",
          again.slice(0, RECENT).map((path) => fileItem(path)),
          "file",
        ),
        under(
          "Files",
          rest.map((path) => fileItem(path)),
          "file",
        ),
      ],
      ...(finder.paths.length === 0 && { note: "No files in this case." }),
    };
  }, [mode, query, commands, bindings, context, finder, error, ran, seen, shown]);

  const pick = (picked: string) => {
    const at = picked.indexOf(":");
    const id = picked.slice(at + 1);
    if (picked.slice(0, at) === "file") {
      onOpenFile({ type: "file", id, title: id.slice(id.lastIndexOf("/") + 1) });
      return;
    }
    setRan((before) => latest(id, before));
    void commands.find((command) => command.id === id)?.run();
  };

  return (
    <CommandPalette
      open={mode !== null}
      onOpenChange={(open) => !open && onModeChange(null)}
      label={last === "commands" ? "Commands" : "Files and commands"}
      placeholder={last === "commands" ? "Do something" : "Open a file, or do something"}
      query={query}
      onQueryChange={setQuery}
      groups={groups}
      onPick={pick}
      {...(note !== undefined && { note })}
    />
  );
}
