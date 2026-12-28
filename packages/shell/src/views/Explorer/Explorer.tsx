import type { CaseEntry, CaseSource } from "@burn/case-model";
import { EmptyState, ErrorState, FileTree, foldersOf, LoadingState } from "@burn/ui";
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import {
  useScrollMemory,
  useViewState,
  type ViewStateStore,
  viewState,
} from "../../layout/view-state";
import type { OpenableItem } from "../../registries/openers";
import styles from "./Explorer.module.css";
import { treeOf } from "./tree";

export type ExplorerProps = {
  /** Lists the open case's files, and says when one comes or goes; null while the case loads. */
  source: Pick<CaseSource, "list" | "watch"> | null;
  /** Why the case couldn't be read. Shown instead of the files. */
  error?: string | null;
  /** The key its open folders and its place are kept under. */
  stateKey: string;
  /** The path of the file on screen now, if one is. */
  shown?: string;
  /** A click looks at a file; a double click keeps it (`pin`). */
  onOpen: (item: OpenableItem, how: { pin: boolean }) => void;
  store?: ViewStateStore;
  className?: string;
};

const none: readonly string[] = [];
const wordsOf = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

/** The entries of a source, listed again when a file comes or goes. */
function useEntries(source: ExplorerProps["source"]) {
  const [state, setState] = useState<{
    of: ExplorerProps["source"];
    entries?: readonly CaseEntry[];
    error?: string;
  }>({ of: null });
  const [tries, setTries] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: another try lists the same source again.
  useEffect(() => {
    if (!source) return;
    let asked = 0;
    const list = () => {
      asked += 1;
      const own = asked;
      // Only the last list asked for counts: an earlier one may answer later.
      source.list().then(
        (entries) => own === asked && setState({ of: source, entries }),
        (reason: unknown) => own === asked && setState({ of: source, error: wordsOf(reason) }),
      );
    };
    list();
    const stop = source.watch((changes) => {
      if (changes.some(({ type }) => type !== "changed")) list();
    });
    return () => {
      asked = -1;
      stop();
    };
  }, [source, tries]);
  const retry = useCallback(() => {
    setState({ of: null });
    setTries((now) => now + 1);
  }, []);
  const current = source !== null && state.of === source ? state : undefined;
  return { entries: current?.entries, error: current?.error, retry };
}

/** The open case's files as a tree. A file opens in the viewer that reads it. */
export function Explorer({
  source,
  error = null,
  stateKey,
  shown,
  onOpen,
  store = viewState,
  className,
}: ExplorerProps) {
  const { entries, error: failed, retry } = useEntries(source);
  const nodes = useMemo(() => entries && treeOf(entries), [entries]);
  const [open, setOpen] = useViewState(`${stateKey}/open`, none, store);
  const expanded = useMemo(() => new Set(open), [open]);
  const viewport = useScrollMemory<HTMLDivElement>(stateKey, store);

  // The file on screen is always in open folders, however it was opened.
  useEffect(() => {
    if (shown === undefined) return;
    setOpen((now) => {
      const missing = foldersOf(shown).filter((folder) => !now.includes(folder));
      return missing.length === 0 ? now : [...now, ...missing];
    });
  }, [shown, setOpen]);

  let body: ReactNode;
  if (error !== null) body = <ErrorState title="The case couldn't be read" detail={error} />;
  else if (failed !== undefined)
    body = <ErrorState title="The files couldn't be listed" detail={failed} onRetry={retry} />;
  else if (!nodes) body = <LoadingState rows={8} label="Loading the files" />;
  else if (nodes.length === 0) body = <EmptyState icon="folder" title="No files in this case" />;
  else {
    body = (
      <FileTree
        className={styles.tree as string}
        nodes={nodes}
        label="Files"
        expanded={expanded}
        onExpandedChange={(next) => setOpen([...next])}
        {...(shown !== undefined && { selected: shown })}
        onOpen={(path, how) =>
          onOpen({ type: "file", id: path, title: path.slice(path.lastIndexOf("/") + 1) }, how)
        }
        viewportRef={viewport}
      />
    );
  }
  return (
    // biome-ignore lint/a11y/useSemanticElements: a named group of the panel, not a form's fieldset.
    <div
      role="group"
      aria-label="Explorer"
      data-testid="explorer"
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      {body}
    </div>
  );
}
