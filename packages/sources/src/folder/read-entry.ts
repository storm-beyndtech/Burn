/// <reference lib="dom.asynciterable" />
import type { folderMachine } from "@burn/case-model";

/**
 * Reads one folder entry through the File System Access API, for the folder machine's `read`
 * effect. Ported from the fork's folder-machine.ts, where it sat beside the pure transitions
 * (docs/intake/folder-draft-machines.md).
 */
export type Entry = FileSystemDirectoryHandle | FileSystemFileHandle;

export async function readFolderEntry(
  root: FileSystemDirectoryHandle,
  path: readonly string[],
  kind: Entry["kind"],
): Promise<folderMachine.Content<Entry>> {
  let dir = root;
  for (const segment of kind === "directory" ? path : path.slice(0, -1))
    dir = await dir.getDirectoryHandle(segment);
  if (kind === "directory") {
    const entries: Entry[] = [];
    for await (const entry of dir.values()) {
      if (!entry.name.startsWith(".")) entries.push(entry);
    }
    entries.sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
    return { type: "directory", entries };
  }
  const name = path.at(-1);
  if (!name || !/\.(md|markdown|txt|csv|tsv|json|jsonl|ya?ml|log)$/i.test(name))
    return { type: "unsupported" };
  const file = await (await dir.getFileHandle(name)).getFile();
  const limit = 256 * 1024;
  return { type: "text", text: await file.slice(0, limit).text(), truncated: file.size > limit };
}
