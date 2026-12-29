import { expect } from "vitest";
import {
  buildIndex,
  type CaseFile,
  detectPatterns,
  type FlowCase,
  importFlowCase,
  nodeId,
  type PatternFinding,
  type PatternRuleId,
} from "../src";

// Made-up transfers for the rules of ADR-051. Every wallet, transaction, time and amount is invented;
// only a mixer's own contracts and known tokens are real addresses, because the rules know them.
export type Event = FlowCase["events"][number];
export type Node = FlowCase["nodes"][number];
export type Chain = Event["chain"];

/** `0x` + the start, filler, and the end: two that share both ends copy each other. */
export const address = (start: string, fill: string, end = "") =>
  `0x${start}${fill.repeat(40).slice(0, 40 - start.length - end.length)}${end}`;

const NOON = Date.parse("2026-11-02T12:00:00Z");
export const at = (seconds: number) =>
  new Date(NOON + seconds * 1000).toISOString().replace(".000Z", "Z");
export const hash = (n: number) => `0x${n.toString(16).padStart(64, "0")}`;

const PLACES: Record<string, number> = { ETH: 18, USDC: 6, DAI: 18 };
let made = 0;
/** One transfer on Ethereum, `seconds` after noon: ETH unless `more` says something else. */
export function send(
  seconds: number,
  from: string,
  to: string,
  amount: string,
  more: Partial<Event> = {},
): Event {
  made += 1;
  const places = PLACES[more.asset ?? "ETH"] as number;
  const [whole = "0", part = ""] = amount.split(".");
  return {
    id: `E${made}`,
    chain: "ethereum",
    timestamp_utc: at(seconds),
    tx: hash(made),
    from,
    to,
    asset: "ETH",
    amount,
    amount_units: `${BigInt(whole + part.padEnd(places, "0"))}`,
    ...more,
  };
}

/** The files of a case with these transfers. A node is a counterparty unless it is given. */
export function filesOf(
  events: readonly Event[],
  nodes: readonly Partial<Node>[] = [],
): CaseFile[] {
  const chains = new Map<string, Set<Chain>>();
  for (const { from, to, chain } of events)
    for (const end of [from, to]) chains.set(end, (chains.get(end) ?? new Set()).add(chain));
  return importFlowCase({
    case: { id: "synthetic", title: "Synthetic" },
    nodes: [...chains].map(([each, on]) => ({
      address: each,
      role: "counterparty",
      label: null,
      chains: [...on],
      ...nodes.find((node) => node.address === each),
    })),
    events: [...events],
    timeline: [],
  } satisfies FlowCase);
}

export const indexOf = (events: readonly Event[], nodes?: readonly Partial<Node>[]) => {
  const index = buildIndex(filesOf(events, nodes));
  expect(index.problems).toEqual([]);
  return index;
};
export const find = (
  rule: PatternRuleId,
  events: readonly Event[],
  nodes?: readonly Partial<Node>[],
) => detectPatterns(indexOf(events, nodes)).filter((finding) => finding.rule === rule);
export const only = (findings: readonly PatternFinding[]) => {
  expect(findings).toHaveLength(1);
  return findings[0] as PatternFinding;
};
export const id = (wallet: string, chain: Chain = "ethereum") => nodeId.wallet(chain, wallet);

/** Whatever order the file has them in, the words, figures and transactions are the same. */
export function expectAnyOrder(
  rule: PatternRuleId,
  events: readonly Event[],
  nodes?: readonly Partial<Node>[],
) {
  // An edge's id is the line it is on, so it is the one thing that may differ.
  const told = (list: readonly Event[]) =>
    find(rule, list, nodes).map(({ edges, ...finding }) => ({ ...finding, edges: edges.length }));
  const straight = told(events);
  expect(straight.length).toBeGreaterThan(0);
  expect(told([...events].reverse())).toEqual(straight);
  const step = [7, 11, 13].find((each) => events.length % each !== 0) as number;
  const shuffled = events.map((_, turn) => events[(turn * step + 3) % events.length] as Event);
  expect(new Set(shuffled).size).toBe(events.length);
  expect(told(shuffled)).toEqual(straight);
}

/** What a finding says: what moved, in UTC, and never who, whose or how sure. */
export function expectPlainWords(findings: readonly PatternFinding[]) {
  expect(findings.length).toBeGreaterThan(0);
  for (const { tier, statement, gaps, notes } of findings) {
    expect(tier).toBe("derived");
    for (const text of [statement, ...gaps, ...Object.values(notes ?? {})]) {
      expect(text).not.toMatch(/[—–]/);
      expect(text).not.toMatch(/undefined|NaN|null|\s{2}|\.\./);
      expect(text).not.toMatch(
        /\b(?:owns?|owner|controls?|controlled|belongs?|same (?:person|operator|entity)|launder\w*|hacker|attacker|verified|confidence|likely|probably|percent)\b|%/i,
      );
    }
    expect(statement).toMatch(/\d{2}:\d{2}:\d{2} UTC/);
  }
}
