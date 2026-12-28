import { type CaseIndex, unresolvedLinks } from "@burn/case-model";
import { JOB_LABEL, type Job, type When, whenOf } from "@burn/viz";
import { jobsIn } from "../../jobs";

/** What is on the chain, in the order the list has them. */
export const KINDS = ["wallet", "token", "program", "tx"] as const;
export type EntityKind = (typeof KINDS)[number];

export interface Entity {
  /** Its node in the index. */
  id: string;
  /** The whole address or signature. */
  address: string;
  /** What the case calls it, if it calls it anything. */
  name?: string;
  /** For a wallet that has one: its job on the map, and the rule that gave it (ADR-044). */
  job?: Job;
  /** For a transaction: when it was, if the case says. */
  when?: When;
  /** What it is found by, in small letters: its name, its address and its job. */
  words: string;
}

export interface MissingName {
  id: string;
  name: string;
  /** Every place that names it, by file and line; a line that names it twice is one place. */
  places: readonly { file: string; line: number }[];
  words: string;
}

export interface Listed extends Record<EntityKind, readonly Entity[]> {
  /** Names in the case's notes that nothing in the case has (BW-04-15). */
  missing: readonly MissingName[];
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const made = new WeakMap<CaseIndex, Listed>();

/**
 * Everything on the chain that the case has, worked out once. What the case has a name for comes
 * first, then what has the most links; a transaction comes by its time, the newest first.
 */
export function entitiesIn(index: CaseIndex): Listed {
  const known = made.get(index);
  if (known) return known;
  const { graph } = index;
  const jobs = jobsIn(index);
  const links = new Map<string, number>();
  const times = new Map<string, When>();
  graph.forEachEdge((_edge, edge, from, to) => {
    links.set(from, (links.get(from) ?? 0) + 1);
    links.set(to, (links.get(to) ?? 0) + 1);
    // A transfer names its transaction, and is not itself a link to it.
    if (!("tx" in edge) || edge.tx === null || edge.firstSeen === null) return;
    if (times.has(edge.tx)) return;
    const when = whenOf(edge);
    if (when) times.set(edge.tx, when);
  });
  const list = (kind: EntityKind): Entity[] => {
    const all: Entity[] = [];
    for (const id of index.nodesByKind.get(kind) ?? []) {
      if (!graph.hasNode(id)) continue;
      const node = graph.getNodeAttributes(id);
      const address = "signature" in node ? node.signature : "address" in node ? node.address : "";
      // A label with an ellipsis is the address again, cut short.
      const name = node.label === address || node.label.includes("…") ? undefined : node.label;
      const job = kind === "wallet" ? jobs.get(id) : undefined;
      const when = kind === "tx" ? times.get(address) : undefined;
      // A wallet no rule fits has no job to show, or to be found by.
      const has = job && job.kind !== "unknown" ? job : undefined;
      all.push({
        id,
        address,
        ...(name !== undefined && { name }),
        ...(has && { job: has }),
        ...(when && { when }),
        words: [name ?? "", address, has ? JOB_LABEL[has.kind] : ""].join("\n").toLowerCase(),
      });
    }
    return all.sort(
      (a, b) =>
        Number(b.name !== undefined) - Number(a.name !== undefined) ||
        (b.when?.time ?? 0) - (a.when?.time ?? 0) ||
        (links.get(b.id) ?? 0) - (links.get(a.id) ?? 0) ||
        byText(a.id, b.id),
    );
  };
  const listed: Listed = {
    wallet: list("wallet"),
    token: list("token"),
    program: list("program"),
    tx: list("tx"),
    missing: unresolvedLinks(index).map(({ id, name, sources }) => {
      const places = sources
        .map(({ file, line }) => ({ file, line }))
        .filter(
          ({ file, line }, at, all) => file !== all[at - 1]?.file || line !== all[at - 1]?.line,
        );
      const words = [name, ...places.map(({ file }) => file)].join("\n").toLowerCase();
      return { id, name, places, words };
    }),
  };
  made.set(index, listed);
  return listed;
}

/** Those that have every word asked for, in the order they were. */
export function having<T extends { words: string }>(all: readonly T[], query: string) {
  const asked = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (asked.length === 0) return all;
  return all.filter(({ words }) => asked.every((word) => words.includes(word)));
}
