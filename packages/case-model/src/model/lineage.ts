import type { CaseSource } from "./case-model";

/**
 * Where a claim's evidence ultimately comes from. Independence is computed here and nowhere else:
 * two artifacts corroborate each other only when they trace back to different providers. Two
 * queries against one indexer, or a table derived from that indexer, are one lineage.
 */
export interface Lineage {
  /** Distinct providers the evidence traces back to. */
  roots: Set<string>;
  /** True when some artifact on the path has no recorded provider. */
  unknown: boolean;
  /** True when the path includes analyst writing rather than chain data. */
  recorded: boolean;
}

export function lineageOf(
  sources: ReadonlyMap<string, CaseSource>,
  ids: readonly string[],
): Lineage {
  const lineage: Lineage = { roots: new Set(), unknown: false, recorded: false };
  const seen = new Set<string>();
  const walk = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const source = sources.get(id);
    if (!source) {
      lineage.unknown = true;
      return;
    }
    if (source.activity === "recorded") lineage.recorded = true;
    else if (source.activity === "acquired") {
      // An acquisition can also be seeded by earlier artifacts (a trace that starts from a list).
      if (source.provider) lineage.roots.add(source.provider.toLowerCase());
      else lineage.unknown = true;
      source.derivedFrom?.forEach(walk);
    } else if (!source.derivedFrom?.length) lineage.unknown = true;
    else source.derivedFrom.forEach(walk);
  };
  ids.forEach(walk);
  return lineage;
}

/** Corroborated means two or more known, distinct providers. Unknown lineage never helps. */
export function isCorroborated(sources: ReadonlyMap<string, CaseSource>, ids: readonly string[]) {
  return lineageOf(sources, ids).roots.size >= 2;
}
