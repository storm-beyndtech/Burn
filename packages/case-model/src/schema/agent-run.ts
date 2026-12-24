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
