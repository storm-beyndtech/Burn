import { z } from "zod";
import { RelativePath, Text, Timestamp } from "./primitives";

/** One line of `agent-runs.jsonl` (ADR-021). */
export const AgentRun = z
  .strictObject({
    id: Text,
    agent: Text,
    request: Text,
    startedAt: Timestamp,
    endedAt: Timestamp,
    credits: z.number().nonnegative(),
    result: z.enum(["ok", "error", "cancelled"]),
    outputs: z.array(RelativePath),
  })
  .refine((run) => Date.parse(run.startedAt) <= Date.parse(run.endedAt), {
    message: "endedAt must not be before startedAt",
    path: ["endedAt"],
  });
export type AgentRun = z.infer<typeof AgentRun>;
