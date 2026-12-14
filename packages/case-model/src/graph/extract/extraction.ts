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
  /**
   * The wallet a note is about (its `address`). A transfer that names the note (`[[WAL-010]]`)
   * then runs between wallets, not notes.
   */
  subject?: string;
  /** What else a note is called in plain text: its `id`, `public_label`, `aliases` and title. */
  names?: string[];
  /** The note's text the index scans for mentions, once every name in the case is known. */
  text?: TextSpan[];
}

/** A run of plain text and where it starts. */
export interface TextSpan {
  line: number;
  column: number;
  text: string;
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
