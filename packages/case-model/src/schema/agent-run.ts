import { z } from "zod";
import { Text, Timestamp } from "./primitives";
import { Sha256Digest } from "./receipt";

/** How a call ended. A refused call was stopped by a budget or a switched-off tool group. */
export const AgentRunResult = z.enum(["ok", "cached", "error", "timeout", "refused"]);
export type AgentRunResult = z.infer<typeof AgentRunResult>;

/** The results that must say why. */
const NEEDS_REASON: ReadonlySet<AgentRunResult> = new Set(["error", "timeout", "refused"]);

/** One line of `agent-runs.jsonl`: one tool call of an agent run (ADR-021, ADR-026). */
export const AgentRun = z
  .strictObject({
    /** The call's own id. */
    id: Text,
    /** The agent run it belongs to: the id its proposals carry. */
    run: Text,
    tool: Text,
    start: Timestamp,
    end: Timestamp,
    /** `usd` is null when the price isn't known, never 0. */
    cost: z.strictObject({
      credits: z.number().nonnegative(),
      usd: z.number().nonnegative().nullable(),
    }),
    result: AgentRunResult,
    reason: Text.optional(),
    /** The chain reads it touched (ADR-025). */
    receipts: z.array(Sha256Digest),
    /** The records it proposed. */
    producedIds: z.array(Text),
    /** What was asked and answered, as text. The answer can hold chain strings: show it as data. */
    request: Text,
    response: Text.optional(),
  })
  .refine((call) => Date.parse(call.start) <= Date.parse(call.end), {
    message: "end must not be before start",
    path: ["end"],
  })
  .refine((call) => call.reason !== undefined || !NEEDS_REASON.has(call.result), {
    message: "a call that failed, timed out or was refused must say why",
    path: ["reason"],
  });
export type AgentRun = z.infer<typeof AgentRun>;

/** How a call's result is said, the same in every view. */
export const AGENT_RUN_RESULT_WORDS: Readonly<Record<AgentRunResult, string>> = {
  ok: "Done",
  cached: "From the cache",
  error: "Failed",
  timeout: "Timed out",
  refused: "Refused",
};

/**
 * Credits or dollars as a whole number and where its point goes, so a price of a hundredth of a cent
 * is shown whole. At least `least` decimals; past nine, what is left is a float's own noise.
 */
export function costUnits(cost: number, least = 0): { value: number; decimals: number } {
  let decimals = least;
  const units = () => cost * 10 ** decimals;
  while (decimals < 9 && Math.abs(units() - Math.round(units())) > 1e-6) decimals++;
  return { value: Math.round(units()), decimals };
}

/** `840 ms`, `12.4 s`, `3m 5s`, `2h 10m`. A log that keeps whole seconds can give 0 for a real call. */
export function tookWords(ms: number): string {
  if (ms <= 0) return "under 1 s";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 59_950) return `${(ms / 1000).toFixed(1).replace(".0", "")} s`;
  const seconds = Math.round(ms / 1000);
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  const minutes = Math.round(seconds / 60);
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
