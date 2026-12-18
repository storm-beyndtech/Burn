import { z } from "zod";
import { StatedConfidence, Text } from "./primitives";

/**
 * An idea under test, with the ids that support or contradict it (ADR-021). Its statuses follow
 * the replay (ADR-031): evidence weakens a hypothesis or closes it; nothing "proves" one.
 */
export const HypothesisStatus = z.enum(["open", "weakened", "closed"]);
export type HypothesisStatus = z.infer<typeof HypothesisStatus>;

export const Hypothesis = z.strictObject({
  id: Text,
  text: Text,
  status: HypothesisStatus,
  confidence: StatedConfidence,
  supports: z.array(Text),
  contradicts: z.array(Text),
});
export type Hypothesis = z.infer<typeof Hypothesis>;
