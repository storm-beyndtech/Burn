import type { CaseEntry, CaseSource } from "@burn/case-model";
import { useCallback, useEffect, useState } from "react";

/** The part of a case's source that says which files it has. */
export type FileList = Pick<CaseSource, "list" | "watch">;

const wordsOf = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

/** The entries of a source, listed again when a file comes or goes. */
export function useEntries(source: FileList | null) {
  const [state, setState] = useState<{
    of: FileList | null;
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
