import type { CaseIndex } from "@burn/case-model";
import {
  type ColourGroup,
  defaultGraphFilters,
  defaultGraphViewState,
  type GraphViewState,
  projectTimeline,
  stagedPlaces,
} from "@burn/viz";

/** How a case asks to be opened: what the graph shows first, and the span of time it is about. */
export interface CaseStart {
  graph: GraphViewState;
  window: readonly [number, number] | null;
}

/** The parts of a traced flow, each in a colour of its own (`part:`, 09-visualization). */
const PARTS: readonly ColourGroup[] = [
  { query: "part:coinbase", colour: 2 },
  { query: "part:unlabelled", colour: 4 },
  { query: "part:cluster", colour: 1 },
  { query: "part:cow", colour: 3 },
  { query: "part:destination", colour: 7 },
  { query: "part:lookalike", colour: 9 },
];

/**
 * How a case that gives its wallets stages opens (ADR-046): the graph's wallets where the map has
 * them, and the time window from its first milestone to its last. Null for any other case, which
 * opens as every case does.
 */
export function flowStart(index: CaseIndex): CaseStart | null {
  const places = stagedPlaces(index);
  if (!places) return null;
  const milestones = projectTimeline(index).current.events.filter(
    (event) => event.kind === "observation",
  );
  const [first, last] = [milestones[0], milestones.at(-1)];
  return {
    graph: {
      ...defaultGraphViewState,
      filters: { ...defaultGraphFilters, nodeKinds: ["wallet"] },
      groups: PARTS,
      // The graph counts up the screen, and the map down it.
      positions: Object.fromEntries(
        Object.entries(places).map(([id, { x, y }]) => [id, { x, y: -y }]),
      ),
    },
    window: first && last ? [first.time, last.time] : null,
  };
}
