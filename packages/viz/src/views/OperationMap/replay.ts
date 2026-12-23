/**
 * BW-06-15: the replay engine behind OperationMap's clock (09-visualization). The time cursor
 * decides what the map shows: a flow appears once the cursor reaches its time, and a wallet once
 * its first flow does. Moving the cursor forward crosses flows. The map fires a comet along each
 * crossed flow, as the replay's map does (rugburn-client `map-renderer.ts` at `33d4a49`, sparks),
 * or under reduced motion lights them in order, without particles.
 *
 * Seeking is a binary search over the flows in time order, and `isShown` is one lookup, so the map
 * can ask about every edge in a frame (budget: under 16ms on the 5k fixture, measured by the
 * viz benchmarks, BW-06-16).
 */
export interface ReplayEvent {
  id: string;
  from: string;
  to: string;
  /** Milliseconds since the epoch; null when the case gives no time. */
  time: number | null;
}

export interface Replay {
  /** The first and last event's time; null when no event has one. */
  readonly domain: readonly [number, number] | null;
  /** The dated events, by time, then by id. */
  readonly order: readonly ReplayEvent[];
  /** How many dated events have happened by `time`: the length of the shown prefix of `order`. */
  shownAt(time: number): number;
  /** The event has happened by `time`. An undated event is always shown: it can't be placed. */
  isShown(id: string, time: number): boolean;
  /** A wallet is shown from its first event on; one with no dated event, always. */
  entityShown(id: string, time: number): boolean;
  /** The events a move from `from` to `to` crosses, in time order; none when moving back. */
  crossed(from: number, to: number): readonly ReplayEvent[];
}

const byTimeThenId = (a: ReplayEvent, b: ReplayEvent) =>
  (a.time as number) - (b.time as number) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function createReplay(events: Iterable<ReplayEvent>): Replay {
  const order: ReplayEvent[] = [];
  const times = new Map<string, number | null>();
  const firstSeen = new Map<string, number>();
  for (const event of events) {
    times.set(event.id, event.time);
    if (event.time === null || !Number.isFinite(event.time)) continue;
    order.push(event);
    for (const end of [event.from, event.to]) {
      const seen = firstSeen.get(end);
      if (seen === undefined || event.time < seen) firstSeen.set(end, event.time);
    }
  }
  order.sort(byTimeThenId);
  const first = order[0];
  const last = order[order.length - 1];
  const domain = first && last ? ([first.time as number, last.time as number] as const) : null;

  /** The count of events with time ≤ `time`. */
  const shownAt = (time: number) => {
    let low = 0;
    let high = order.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (((order[middle] as ReplayEvent).time as number) <= time) low = middle + 1;
      else high = middle;
    }
    return low;
  };

  return {
    domain,
    order,
    shownAt,
    isShown(id, time) {
      const at = times.get(id);
      if (at === undefined) return false;
      return at === null || at <= time;
    },
    entityShown(id, time) {
      const seen = firstSeen.get(id);
      return seen === undefined || seen <= time;
    },
    crossed(from, to) {
      if (!(to > from)) return [];
      return order.slice(shownAt(from), shownAt(to));
    },
  };
}
