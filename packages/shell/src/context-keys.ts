// BW-07-06: when a command applies. A clause is a few terms joined by `&&`: `key`, `!key`,
// `key == value` or `key != value`. Nothing more of an editor's grammar is needed yet.

/** What is so right now, by name: `hasSelection`, `view.map`. A name nobody knows is undefined. */
export type ContextKeys = (key: string) => string | boolean | undefined;

const TERM = /^(!?)([\w.-]+)(?:\s*(==|!=)\s*([\w.-]+))?$/;

/** Whether a clause holds. Without one, always; one that can't be read throws, so a test finds it. */
export function holds(when: string | undefined, context: ContextKeys): boolean {
  if (when === undefined) return true;
  // Every term is read before any is asked about, so a slip in the last one is found too.
  const terms = when.split("&&").map((term) => {
    const read = TERM.exec(term.trim());
    if (!read || (read[1] && read[3])) throw new Error(`"${term.trim()}" isn't a when clause`);
    return read;
  });
  return terms.every(([, not, key, compare, value]) => {
    const is = context(key as string);
    if (compare) return (String(is) === value) === (compare === "==");
    return Boolean(is) !== Boolean(not);
  });
}
