import { z } from "zod";
import { RelativePath, Text } from "./primitives";

/**
 * A Markdown note in the case folder (ADR-021). Wikilinks and claim blocks
 * stay in `body`; extractors parse them out, so they aren't stored twice.
 */
export const Note = z.strictObject({
  path: RelativePath,
  title: Text,
  body: z.string(),
  frontmatter: z.record(z.string(), z.unknown()),
});
export type Note = z.infer<typeof Note>;
