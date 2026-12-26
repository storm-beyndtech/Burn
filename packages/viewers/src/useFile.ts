import { useCallback, useEffect, useState } from "react";
import type { ViewerProps } from "./types";

type Read<T> = { path: string; value?: T; error?: string };

/**
 * A file as a tab shows it: read once, then parsed, or why it couldn't be. A slow answer for a file
 * the tab has left is dropped. `parse` is made once, outside the component.
 */
export function useFile<T>(
  path: string,
  read: ViewerProps["read"],
  parse: (bytes: Uint8Array) => T | Promise<T>,
) {
  const [state, setState] = useState<Read<T> | null>(null);
  const load = useCallback(() => {
    let live = true;
    setState(null);
    read(path)
      .then(parse)
      .then(
        (value) => live && setState({ path, value }),
        (reason: unknown) =>
          live &&
          setState({ path, error: reason instanceof Error ? reason.message : String(reason) }),
      );
    return () => {
      live = false;
    };
  }, [path, read, parse]);
  useEffect(load, [load]);
  const current = state?.path === path ? state : null;
  return {
    value: current?.value ?? null,
    loading: current === null,
    ...(current?.error !== undefined && { error: current.error, onRetry: load }),
  };
}
