import type { LegendItem } from "@burn/ui";

/**
 * BW-06-27: a wallet's job on the case map, from its funds links alone (ADR-044). A job is derived,
 * never observed: each comes with the rule that gave it, in words, for the reader to check, and a
 * wallet no rule fits says so rather than taking the nearest one.
 */
export type JobKind =
  | "money-in"
  | "pays-out"
  | "passes-on"
  | "collects"
  | "end-of-trail"
  | "unknown";

export interface Job {
  kind: JobKind;
  /** Why, in words: `Received from 24 wallets and paid 1`. */
  rule: string;
}

export const JOB_LABEL: Record<JobKind, string> = {
  "money-in": "Money in",
  "pays-out": "Pays out",
  "passes-on": "Passes on",
  collects: "Collects",
  "end-of-trail": "End of the trail",
  unknown: "Job unknown",
};

/** The jobs in the order money runs, for a legend; shapes as the map draws them. */
export const JOB_KEY: readonly {
  kind: JobKind;
  token: LegendItem["token"];
  shape: LegendItem["shape"];
}[] = [
  { kind: "money-in", token: "jobMoneyIn", shape: "circle" },
  { kind: "pays-out", token: "jobPaysOut", shape: "circle" },
  { kind: "passes-on", token: "jobPassesOn", shape: "circle" },
  { kind: "collects", token: "jobCollects", shape: "square" },
  { kind: "end-of-trail", token: "jobEndOfTrail", shape: "circle" },
  { kind: "unknown", token: "mapNode", shape: "circle" },
];

/** This many wallets on one side make a fan. */
export const FAN = 5;
/** A fan is the wallet's job when that side has this many times the other's wallets. */
export const FAN_RATIO = 3;
/** Up to this many on each side, money passed through. */
export const PASS_MOST = 2;

const wallets = (count: number) => `${count} wallet${count === 1 ? "" : "s"}`;

/** The job of a wallet that received funds from `from` other wallets and sent funds to `to`. */
export function jobOf(from: number, to: number): Job {
  if (from === 0 && to === 0) return { kind: "unknown", rule: "No funds on record" };
  if (from === 0) {
    return { kind: "money-in", rule: `Paid ${wallets(to)}; nothing on record funded it` };
  }
  const both = `Received from ${wallets(from)} and paid ${to}`;
  if (from >= FAN && from >= to * FAN_RATIO) {
    return {
      kind: "collects",
      rule: to === 0 ? `Received from ${wallets(from)}; no payment out on record` : both,
    };
  }
  if (to === 0) {
    return {
      kind: "end-of-trail",
      rule: `Received from ${wallets(from)}; no payment out on record`,
    };
  }
  if (to >= FAN && to >= from * FAN_RATIO) return { kind: "pays-out", rule: both };
  if (from <= PASS_MOST && to <= PASS_MOST) return { kind: "passes-on", rule: both };
  return { kind: "unknown", rule: `${both}: no single job fits` };
}

/** Every wallet's job, from the funds links between them. Dust pays nobody, so it gives no job. */
export function jobsOf(
  ids: readonly string[],
  links: readonly { from: string; to: string; dust?: boolean }[],
): Map<string, Job> {
  const senders = new Map<string, Set<string>>();
  const receivers = new Map<string, Set<string>>();
  const note = (map: Map<string, Set<string>>, key: string, other: string) => {
    const set = map.get(key);
    if (set) set.add(other);
    else map.set(key, new Set([other]));
  };
  const dusted = new Set<string>();
  for (const { from, to, dust } of links) {
    if (from === to) continue;
    if (dust) {
      dusted.add(from).add(to);
      continue;
    }
    note(senders, to, from);
    note(receivers, from, to);
  }
  return new Map(
    ids.map((id) => {
      const job = jobOf(senders.get(id)?.size ?? 0, receivers.get(id)?.size ?? 0);
      const only = dusted.has(id) && !senders.has(id) && !receivers.has(id);
      return [id, only ? { ...job, rule: "Only dust on record, no money" } : job];
    }),
  );
}
