import { sha256Hex } from "../import/prepared-case-v2";
import type { CoverageRecord } from "../schema/coverage";
import type { ConfidenceWord, StatedConfidence } from "../schema/primitives";
import type { CaseIndex } from "./index";
import { type EdgeKind, type GraphEdge, isReported } from "./types";

/**
 * Evidence queries (ADR-032, BW-05-14): for workflows, `burn verify` and agents, not for drawing.
 * An answer says what it covered and what it couldn't judge, each told apart:
 *
 * - **missing history:** the case's coverage records leave a gap in the window, or say nothing
 *   (unknown);
 * - **skipped rows:** rows the transfer tables hold that the index couldn't read;
 * - **confidence it couldn't judge:** a word against a number, or a number against a word;
 * - **undated:** transfers with no time, against a time window;
 * - **reported:** transfers that name no transaction, so they are no evidence (ADR-031);
 * - **stopped:** the run reached its budget before it finished.
 *
 * "No path" is said within its scope: the network, window, roles and coverage it searched. A
 * display limit only trims what `shown` lists: the result and its digest never depend on it.
 */

export type EvidencePredicate =
  /** A directed path from one wallet to another over the allowed roles (funds only, by default). */
  | { type: "path"; from: string; to: string }
  /** Every transfer into or out of a wallet. */
  | { type: "transfers"; wallet: string };

export interface EvidenceRequest {
  predicate: EvidencePredicate;
  /** The edge kinds a path may use. Default `["funds"]`: paying a fee isn't funding. */
  roles?: EdgeKind[];
  /** Only transfers on this network; a transfer with no network is unknown, and left out. */
  network?: string;
  /** `[from, to)`, ISO times. */
  window?: { from: string; to: string };
  minConfidence?: StatedConfidence;
  /** How many edges the run may examine before it stops. Analytical, never a display cap. */
  budget?: { edges: number };
  /** The case's coverage records: what was fetched. */
  coverage: CoverageRecord[];
  /** How many matched ids `shown` lists. Changes nothing else. */
  display?: { limit: number };
}

export type CoverageState = "complete" | "incomplete" | "unknown";

export interface CoverageGap {
  /** The wallet whose history has the gap, as a node id. */
  wallet: string;
  /** `missing` (a hole between records), `stopped` (paging stopped early) or `unknown` (no record). */
  kind: "missing" | "stopped" | "unknown";
  from: string | null;
  to: string | null;
}

export interface EvidenceAnswer {
  /** `complete`: the run finished. `partial`: it stopped at its budget. */
  status: "complete" | "partial";
  /** Matched funds edge ids (a path's edges in order, or a wallet's transfers by id). */
  matched: string[];
  /** For a path: its nodes, or null when none was found within the scope below. */
  path: string[] | null;
  /** Lamports moved by the matched transfers whose identity is exact or matched. */
  total: string;
  scope: {
    network: string | null;
    window: { from: string; to: string } | null;
    roles: EdgeKind[];
  };
  coverage: { state: CoverageState; gaps: CoverageGap[]; records: number };
  excluded: {
    /** Rows the case's transfer tables hold that weren't read, by reason. */
    skippedRows: { reason: string; count: number }[];
    /** Transfers and co-signings that name no transaction: nobody can check them. */
    reported: number;
    /** Edges whose confidence couldn't be compared with the filter. */
    confidence: number;
    /** Transfers with no time, against the window. */
    undated: number;
    /** Transfers on another network, or with none stated, when a network was asked for. */
    network: number;
    /** Matched transfers left out of `total`: uncertain copies or conflicting positions. */
    identity: number;
  };
  stopped: { reason: "budget"; examined: number } | null;
  /** One sentence a reader can quote: what was found, or within what nothing was. */
  summary: string;
  /** `sha256:` of everything above, except `shown`. */
  digest: string;
  /** The first `display.limit` matched ids, for a view. */
  shown: string[];
}

const ms = (time: string) => Date.parse(time);
const WORDS: Record<ConfidenceWord, number> = { low: 0, medium: 1, high: 2 };

/**
 * The query module's rules (./query.ts), for one edge: a confidence word compares only with
 * words and a number only with numbers; a transfer with no time can't be placed in a window.
 */
function judgeEdge(
  edge: GraphEdge,
  filter: {
    kinds: EdgeKind[];
    minConfidence?: StatedConfidence;
    window: { from: string; to: string } | null;
  },
): "pass" | "fail" | "confidence" | "undated" {
  if (!filter.kinds.includes(edge.kind)) return "fail";
  const least = filter.minConfidence;
  if (least !== undefined) {
    const stated = edge.confidence;
    if (typeof least === "number" && typeof stated === "number") {
      if (stated < least) return "fail";
    } else if (typeof least === "string" && typeof stated === "string") {
      if (WORDS[stated] < WORDS[least]) return "fail";
    } else return "confidence";
  }
  if (filter.window && edge.kind === "funds") {
    const first = edge.firstSeen ?? edge.lastSeen;
    const last = edge.lastSeen ?? edge.firstSeen;
    if (first === null || last === null) return "undated";
    if (ms(first) >= ms(filter.window.to) || ms(last) < ms(filter.window.from)) return "fail";
  }
  return "pass";
}

/** The gaps in one wallet's coverage over `window` (or over its records' span when none). */
function gapsFor(
  wallet: string,
  address: string,
  network: string | null,
  window: { from: string; to: string } | null,
  records: CoverageRecord[],
): CoverageGap[] {
  const mine = records.filter(
    (record) =>
      (record.scope.accounts === "every" || record.scope.accounts.includes(address)) &&
      (network === null || record.network === network),
  );
  if (!mine.length)
    return [{ wallet, kind: "unknown", from: window?.from ?? null, to: window?.to ?? null }];
  const timed = mine.filter((record) => record.interval.unit === "time");
  if (timed.length < mine.length && window)
    return [{ wallet, kind: "unknown", from: window.from, to: window.to }];
  const gaps: CoverageGap[] = [];
  for (const record of timed)
    if (record.pagination !== "complete")
      gaps.push({ wallet, kind: "stopped", from: record.interval.from, to: record.interval.to });
  const spans = timed
    .map((record) => [ms(record.interval.from), ms(record.interval.to)] as const)
    .sort((a, b) => a[0] - b[0]);
  const start = window ? ms(window.from) : (spans[0]?.[0] ?? 0);
  const end = window ? ms(window.to) : Math.max(...spans.map((span) => span[1]));
  let reached = start;
  const iso = (value: number) => new Date(value).toISOString().replace(".000Z", "Z");
  for (const [from, to] of spans) {
    if (to <= reached) continue;
    if (from > reached && reached < end)
      gaps.push({ wallet, kind: "missing", from: iso(reached), to: iso(Math.min(from, end)) });
    reached = Math.max(reached, to);
  }
  if (reached < end) gaps.push({ wallet, kind: "missing", from: iso(reached), to: iso(end) });
  return gaps;
}

const canonical = (value: unknown) =>
  JSON.stringify(value, (_, item) => (typeof item === "bigint" ? `${item}n` : item));
interface Platform {
  TextEncoder: new () => { encode(text: string): Uint8Array };
}
const encoder = new (globalThis as unknown as Platform).TextEncoder();

export async function evidenceQuery(
  index: CaseIndex,
  request: EvidenceRequest,
): Promise<EvidenceAnswer> {
  const { graph } = index;
  const roles = request.roles ?? ["funds"];
  const window = request.window ?? null;
  const network = request.network ?? null;
  const filter = {
    kinds: roles,
    window,
    ...(request.minConfidence !== undefined && { minConfidence: request.minConfidence }),
  };
  const excluded = { reported: 0, confidence: 0, undated: 0, network: 0, identity: 0 };
  const counted = new Set<string>();
  const budget = request.budget?.edges ?? Number.POSITIVE_INFINITY;
  let examined = 0;
  let stopped = false;

  /** Whether the run may use an edge; counts each exclusion once. */
  const usable = (id: string, edge: GraphEdge): boolean => {
    const verdict = judgeEdge(edge, filter);
    const once = (key: keyof typeof excluded) => {
      if (!counted.has(id)) excluded[key]++;
      counted.add(id);
      return false;
    };
    if (verdict === "fail") return false;
    if (isReported(edge)) return once("reported");
    if (verdict !== "pass") return once(verdict);
    if (network !== null && edge.kind === "funds" && (edge.network ?? null) !== network)
      return once("network");
    return true;
  };

  const visited = new Set<string>();
  let matched: string[] = [];
  let path: string[] | null = null;
  const predicate = request.predicate;
  if (predicate.type === "transfers") {
    visited.add(predicate.wallet);
    if (graph.hasNode(predicate.wallet)) {
      for (const id of [
        ...graph.inEdges(predicate.wallet),
        ...graph.outEdges(predicate.wallet),
      ].sort()) {
        if (examined >= budget) {
          stopped = true;
          break;
        }
        examined++;
        const edge = graph.getEdgeAttributes(id);
        if (edge.kind === "funds" && usable(id, edge)) matched.push(id);
      }
    }
  } else {
    // Breadth first over the allowed roles, edges in id order, so the same graph gives the same path.
    const parent = new Map<string, [string, string]>();
    const queue = [predicate.from];
    visited.add(predicate.from);
    search: while (queue.length) {
      const node = queue.shift() as string;
      if (!graph.hasNode(node)) continue;
      for (const id of [...graph.outEdges(node)].sort()) {
        if (examined >= budget) {
          stopped = true;
          break search;
        }
        examined++;
        const edge = graph.getEdgeAttributes(id);
        const next = graph.target(id);
        if (visited.has(next) || !usable(id, edge)) continue;
        visited.add(next);
        parent.set(next, [node, id]);
        if (next === predicate.to) break search;
        queue.push(next);
      }
    }
    if (parent.has(predicate.to)) {
      const nodes = [predicate.to];
      const edges: string[] = [];
      let at = predicate.to;
      while (at !== predicate.from) {
        const [previous, edge] = parent.get(at) as [string, string];
        edges.unshift(edge);
        nodes.unshift(previous);
        at = previous;
      }
      path = nodes;
      matched = edges;
    }
  }

  let total = 0n;
  for (const id of matched) {
    const edge = graph.getEdgeAttributes(id);
    if (edge.kind !== "funds") continue;
    if (edge.identity === "uncertain" || edge.identity === "conflict") excluded.identity++;
    else total += edge.amount.units;
  }

  // Coverage over the wallets the answer rests on: the ones the run looked at.
  const gaps: CoverageGap[] = [];
  for (const wallet of [...visited].sort()) {
    if (!wallet.startsWith("wallet:")) continue;
    const address = wallet.slice(wallet.indexOf(":", "wallet:".length) + 1);
    gaps.push(...gapsFor(wallet, address, network, window, request.coverage));
  }
  const state: CoverageState = gaps.some((gap) => gap.kind === "unknown")
    ? "unknown"
    : gaps.length
      ? "incomplete"
      : "complete";

  const skipped = new Map<string, number>();
  for (const problem of index.problems) {
    if (!/\.csv$/i.test(problem.source.file)) continue;
    skipped.set(problem.message, (skipped.get(problem.message) ?? 0) + 1);
  }
  const skippedRows = [...skipped]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([reason, count]) => ({ reason, count }));

  const within = [
    network ? `on ${network}` : "on any network",
    window ? `from ${window.from} to ${window.to}` : "at any time",
    `over ${roles.join(", ")} edges`,
    `coverage ${state}${gaps.length ? ` (${gaps.length} gap${gaps.length > 1 ? "s" : ""})` : ""}`,
  ].join(", ");
  const left = [
    excluded.reported && `${excluded.reported} reported with no signature`,
    excluded.undated && `${excluded.undated} undated`,
    excluded.confidence && `${excluded.confidence} with confidence it couldn't compare`,
    excluded.network && `${excluded.network} on another or no network`,
    skippedRows.length && `${skippedRows.reduce((sum, row) => sum + row.count, 0)} unread rows`,
  ].filter(Boolean);
  const found =
    predicate.type === "path"
      ? path
        ? `A path of ${matched.length} edge${matched.length === 1 ? "" : "s"}`
        : stopped
          ? "No path found before the run stopped at its budget"
          : "No path"
      : `${matched.length} transfer${matched.length === 1 ? "" : "s"}`;
  const summary = `${found} ${within}${left.length ? `; left out: ${left.join(", ")}` : ""}.`;

  const body = {
    status: stopped ? ("partial" as const) : ("complete" as const),
    matched,
    path,
    total: String(total),
    scope: { network, window, roles },
    coverage: { state, gaps, records: request.coverage.length },
    excluded: { skippedRows, ...excluded },
    stopped: stopped ? { reason: "budget" as const, examined } : null,
    summary,
  };
  const digest = `sha256:${await sha256Hex(
    encoder.encode(canonical({ predicate, minConfidence: request.minConfidence ?? null, ...body })),
  )}`;
  return { ...body, digest, shown: matched.slice(0, request.display?.limit ?? matched.length) };
}
