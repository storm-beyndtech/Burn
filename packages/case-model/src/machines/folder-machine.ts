/**
 * Opening a case folder, one path at a time (ported from the fork, docs/intake/folder-draft-machines.md).
 * Pure: the browser adapter (packages/sources, BW-04-09) owns the handles and runs the effects.
 * `Entry` is whatever entry the adapter lists, so this file needs no DOM types.
 */
export type Content<Entry = unknown> =
  | { type: "directory"; entries: Entry[] }
  | { type: "text"; text: string; truncated: boolean }
  | { type: "unsupported" };
export type State<Entry = unknown> =
  | { status: "loading"; path: readonly string[] }
  | { status: "ready"; path: readonly string[]; content: Content<Entry> }
  | { status: "failed"; path: readonly string[] }
  | { status: "disposed" };
export type Event<Entry = unknown> =
  | { type: "open"; path: readonly string[] }
  | { type: "loaded"; path: readonly string[]; content: Content<Entry> }
  | { type: "failed"; path: readonly string[] }
  | { type: "dispose" };

export function transition<Entry>(state: State<Entry>, event: Event<Entry>): State<Entry> {
  if (state.status === "disposed") return state;
  if (event.type === "dispose") return { status: "disposed" };
  if (event.type === "open") return { status: "loading", path: event.path };
  // A new path array is the request identity, even when reopening the same file.
  if (state.status !== "loading" || state.path !== event.path) return state;
  if (event.type === "failed") return { status: "failed", path: event.path };
  return { status: "ready", path: event.path, content: event.content };
}

/** What the caller runs after a step: read the opened path, or let go of the folder. */
export type Effect = { type: "read"; path: readonly string[] } | { type: "release" };

/** `transition`, plus the effects to run. A refused event changes nothing and runs nothing. */
export function step<Entry>(
  state: State<Entry>,
  event: Event<Entry>,
): { state: State<Entry>; effects: Effect[] } {
  const next = transition(state, event);
  if (next === state) return { state, effects: [] };
  if (next.status === "loading")
    return { state: next, effects: [{ type: "read", path: next.path }] };
  if (next.status === "disposed") return { state: next, effects: [{ type: "release" }] };
  return { state: next, effects: [] };
}
