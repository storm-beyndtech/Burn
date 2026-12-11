import { z } from "zod";
import { Confidence, Text } from "./primitives";

/** An idea under test, with the ids that support or contradict it (ADR-021). */
export const Hypothesis = z.strictObject({
  id: Text,
  text: Text,
  status: z.enum(["open", "supported", "rejected"]),
  confidence: Confidence,
  supports: z.array(Text),
  contradicts: z.array(Text),
});
export type Hypothesis = z.infer<typeof Hypothesis>;
