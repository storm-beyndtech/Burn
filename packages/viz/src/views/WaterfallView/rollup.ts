import type { AgentRun, AgentRunResult } from "@burn/case-model";

/**
 * BW-10-02: what the agents' tool calls add up to (09-visualization): in total, by tool, by result
 * and by the UTC hour a call started in.
 */

export interface RollupSum {
  calls: number;
  credits: number;
  /** The dollars of the calls whose price is known. */
  usd: number;
  /** Calls with no known price. With any, `usd` is a floor and never the whole cost. */
  unpriced: number;
  /** Milliseconds the calls took, added up; calls that overlap count twice. */
  time: number;
}

export interface RollupRow<K> extends RollupSum {
  key: K;
}

export interface Rollup {
  total: RollupSum;
  /** The dearest first, then by name. */
  byTool: readonly RollupRow<string>[];
  /** In `RESULTS` order, only those that happened. */
  byResult: readonly RollupRow<AgentRunResult>[];
  /** Keyed by the hour's start in milliseconds, oldest first; an hour with no calls has no row. */
  byHour: readonly RollupRow<number>[];
}

export const RESULTS = ["ok", "cached", "error", "timeout", "refused"] as const;

const HOUR = 3_600_000;

const nothing = (): RollupSum => ({ calls: 0, credits: 0, usd: 0, unpriced: 0, time: 0 });

function add(sum: RollupSum, call: AgentRun) {
  sum.calls++;
  sum.credits += call.cost.credits;
  if (call.cost.usd === null) sum.unpriced++;
  else sum.usd += call.cost.usd;
  sum.time += Date.parse(call.end) - Date.parse(call.start);
}

export function rollup(calls: readonly AgentRun[]): Rollup {
  const total = nothing();
  const tools = new Map<string, RollupSum>();
  const results = new Map<AgentRunResult, RollupSum>();
  const hours = new Map<number, RollupSum>();
  const into = <K>(groups: Map<K, RollupSum>, key: K, call: AgentRun) => {
    let sum = groups.get(key);
    if (!sum) {
      sum = nothing();
      groups.set(key, sum);
    }
    add(sum, call);
  };
  for (const call of calls) {
    add(total, call);
    into(tools, call.tool, call);
    into(results, call.result, call);
    into(hours, Math.floor(Date.parse(call.start) / HOUR) * HOUR, call);
  }
  const rows = <K>(groups: Map<K, RollupSum>) => [...groups].map(([key, sum]) => ({ key, ...sum }));
  return {
    total,
    byTool: rows(tools).sort((a, b) => b.credits - a.credits || (a.key < b.key ? -1 : 1)),
    byResult: rows(results).sort((a, b) => RESULTS.indexOf(a.key) - RESULTS.indexOf(b.key)),
    byHour: rows(hours).sort((a, b) => a.key - b.key),
  };
}

/** The node a call has in the shared selection: calls aren't in the knowledge graph (ADR-021). */
export const callNode = (call: Pick<AgentRun, "id">) => `run:${call.id}`;

/** The calls that ran in the shared time window, all of them with none set, in the order they started. */
export function callsBetween(
  calls: readonly AgentRun[],
  window: readonly [number, number] | null,
): AgentRun[] {
  const timed = calls.map((call) => ({
    call,
    start: Date.parse(call.start),
    end: Date.parse(call.end),
  }));
  return timed
    .filter(({ start, end }) => !window || (start <= window[1] && end >= window[0]))
    .sort((a, b) => a.start - b.start || a.end - b.end)
    .map(({ call }) => call);
}
