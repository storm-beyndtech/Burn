import type { GraphEdge, GraphNode, SourcePosition } from "../types";

/**
 * What one extractor returns for one file. Extractors are pure and see one file at a time, so a
 * link to another file points at `unresolved:<name>`; the index resolves names across the case
 * (BW-04-12, BW-04-15). Input it can't read is reported, never dropped quietly.
 */
export interface Extraction {
  nodes: GraphNode[];
  edges: GraphEdge[];
  problems: { source: SourcePosition; message: string }[];
}

export const emptyExtraction = (): Extraction => ({ nodes: [], edges: [], problems: [] });

export const at = (file: string, line: number, column = 1): SourcePosition => ({
  file,
  line,
  column,
});

/** Short labels for long keys: `EiSz…5VQJ`. */
export const shorten = (value: string, keep = 4) =>
  value.length > keep * 2 + 1 ? `${value.slice(0, keep)}…${value.slice(-keep)}` : value;
