import type { GraphViewNode } from "../../projections/graph";

/**
 * BW-06-12: colour groups, as Obsidian's graph has them (09-visualization). An ordered list of
 * `{query, colour}` rules; the first rule a node matches colours it. Colours are only ever the
 * `--viz-group-*` tokens, named here by number, so a theme decides what each looks like. Groups
 * are plain data and persist with the view's state.
 *
 * A query is words separated by spaces, and a node must match every one:
 * - `kind:wallet` matches a node kind;
 * - `id:…` and `label:…` match text inside the node's id or label;
 * - `part:…` matches text inside the part the case says a wallet plays (ADR-046);
 * - a bare word matches text inside the label or the id.
 * Matching ignores case. An empty query matches nothing.
 */
export const GROUP_COLOURS = 12;
/** A `--viz-group-*` token by number, 1 to 12. */
export type GroupColour = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export interface ColourGroup {
  query: string;
  colour: GroupColour;
}

export const groupToken = (colour: GroupColour) => `--viz-group-${colour}`;

export type GroupMatcher = (node: GraphViewNode) => boolean;
export type ParsedQuery = { ok: true; match: GroupMatcher } | { ok: false; error: string };

const KEYS = new Set(["kind", "id", "label", "part"]);

export function parseGroupQuery(query: string): ParsedQuery {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { ok: true, match: () => false };
  const tests: GroupMatcher[] = [];
  for (const word of words) {
    const colon = word.indexOf(":");
    if (colon <= 0) {
      tests.push(
        (node) => node.label.toLowerCase().includes(word) || node.id.toLowerCase().includes(word),
      );
      continue;
    }
    const key = word.slice(0, colon);
    const text = word.slice(colon + 1);
    if (!KEYS.has(key))
      return { ok: false, error: `unknown filter "${key}:"; use kind:, id:, label: or part:` };
    if (!text) return { ok: false, error: `"${key}:" needs something to match` };
    if (key === "kind") tests.push((node) => node.kind === text);
    else if (key === "part") tests.push((node) => node.part?.toLowerCase().includes(text) ?? false);
    else if (key === "id") tests.push((node) => node.id.toLowerCase().includes(text));
    else tests.push((node) => node.label.toLowerCase().includes(text));
  }
  return { ok: true, match: (node) => tests.every((test) => test(node)) };
}

/** Each node's group colour: the first rule it matches, in order. Rules that don't parse match nothing. */
export function colourNodes(groups: readonly ColourGroup[], nodes: Iterable<GraphViewNode>) {
  const rules = groups.flatMap((group) => {
    const parsed = parseGroupQuery(group.query);
    return parsed.ok ? [{ match: parsed.match, colour: group.colour }] : [];
  });
  const colours = new Map<string, GroupColour>();
  if (rules.length === 0) return colours;
  for (const node of nodes) {
    const rule = rules.find((each) => each.match(node));
    if (rule) colours.set(node.id, rule.colour);
  }
  return colours;
}

/** What the Legend lists: each rule, in order, with its token. */
export const groupLegend = (groups: readonly ColourGroup[]) =>
  groups.map((group) => ({ label: group.query, token: groupToken(group.colour) }));

/** A new rule takes the first colour no rule uses yet, or the first colour when all are taken. */
export function addGroup(groups: readonly ColourGroup[], query = ""): ColourGroup[] {
  const used = new Set(groups.map((group) => group.colour));
  const free = (Array.from({ length: GROUP_COLOURS }, (_, i) => i + 1) as GroupColour[]).find(
    (colour) => !used.has(colour),
  );
  return [...groups, { query, colour: free ?? 1 }];
}

/** Moves a rule up (-1) or down (+1); a move past either end changes nothing. */
export function moveGroup(groups: readonly ColourGroup[], at: number, by: -1 | 1): ColourGroup[] {
  const to = at + by;
  if (at < 0 || at >= groups.length || to < 0 || to >= groups.length) return [...groups];
  const next = [...groups];
  [next[at], next[to]] = [next[to] as ColourGroup, next[at] as ColourGroup];
  return next;
}

export const removeGroup = (groups: readonly ColourGroup[], at: number) =>
  groups.filter((_, index) => index !== at);

export const updateGroup = (
  groups: readonly ColourGroup[],
  at: number,
  change: Partial<ColourGroup>,
) => groups.map((group, index) => (index === at ? { ...group, ...change } : group));
