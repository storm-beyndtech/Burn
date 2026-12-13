import { folderMachine } from "@burn/case-model";
import { type Entry, readFolderEntry } from "./read-entry";

type State = folderMachine.State<Entry>;

export interface FolderSession {
  /** The machine's current state. */
  readonly state: State;
  /** Opens a folder or a file; `[]` with "directory" is the root. */
  open(path: readonly string[], kind: Entry["kind"]): void;
  /** Ends the session. Reads still in flight are dropped, and the root handle is let go. */
  dispose(): void;
  /** Calls `listener` after every state change. Returns the function that stops it. */
  subscribe(listener: (state: State) => void): () => void;
}

/**
 * Runs the folder machine (case-model) against a picked folder, opening its root at once. Each
 * event goes through `step`,
 * and its effects run here. A read that comes back after a newer open, or after disposal, is
 * refused by the machine, so it can't replace what's on screen. `read` defaults to
 * `readFolderEntry`; tests pass a fake.
 */
export function createFolderSession(
  root: FileSystemDirectoryHandle,
  read: typeof readFolderEntry = readFolderEntry,
): FolderSession {
  // As in the fork: start loading the root, then open it as a fresh request.
  let state: State = { status: "loading", path: [] };
  let handle: FileSystemDirectoryHandle | null = root;
  const kinds = new WeakMap<readonly string[], Entry["kind"]>();
  const listeners = new Set<(state: State) => void>();

  const dispatch = (event: folderMachine.Event<Entry>) => {
    const result = folderMachine.step(state, event);
    if (result.state === state) return;
    state = result.state;
    for (const listener of [...listeners]) listener(state);
    for (const effect of result.effects) {
      if (effect.type === "release") {
        handle = null;
        continue;
      }
      const path = effect.path;
      const current = handle;
      if (!current) continue;
      read(current, path, kinds.get(path) ?? "file").then(
        (content) => dispatch({ type: "loaded", path, content }),
        () => dispatch({ type: "failed", path }),
      );
    }
  };

  const session: FolderSession = {
    get state() {
      return state;
    },
    open(segments, kind) {
      const path = [...segments];
      kinds.set(path, kind);
      dispatch({ type: "open", path });
    },
    dispose() {
      dispatch({ type: "dispose" });
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  session.open([], "directory");
  return session;
}
