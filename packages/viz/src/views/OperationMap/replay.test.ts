import { buildIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { describe, expect, it } from "vitest";
import { projectOperation } from "../../projections/operation";
import { createReplay, type ReplayEvent } from "./replay";

const T = Date.UTC(2026, 7, 24, 20);
const event = (id: string, from: string, to: string, minutes: number | null): ReplayEvent => ({
  id,
  from,
  to,
  time: minutes === null ? null : T + minutes * 60_000,
});
const at = (minutes: number) => T + minutes * 60_000;

const events = [
  event("f3", "B", "C", 30),
  event("f1", "A", "B", 0),
  event("f2", "A", "C", 10),
  event("f2b", "A", "D", 10),
  event("u1", "X", "Y", null),
];

describe("createReplay", () => {
  const replay = createReplay(events);

  it("orders the dated events by time, then id, and spans them", () => {
    expect(replay.order.map((each) => each.id)).toEqual(["f1", "f2", "f2b", "f3"]);
    expect(replay.domain).toEqual([at(0), at(30)]);
  });

  it("shows an event once the cursor reaches it, and an undated one always", () => {
    expect(replay.shownAt(at(0) - 1)).toBe(0);
    expect(replay.shownAt(at(0))).toBe(1);
    expect(replay.shownAt(at(10))).toBe(3);
    expect(replay.shownAt(at(99))).toBe(4);
    expect(replay.isShown("f3", at(29))).toBe(false);
    expect(replay.isShown("f3", at(30))).toBe(true);
    expect(replay.isShown("u1", at(-100))).toBe(true);
    expect(replay.isShown("unknown", at(99))).toBe(false);
  });

  it("shows a wallet from its first event on, and one with no dated event always", () => {
    expect(replay.entityShown("C", at(9))).toBe(false);
    expect(replay.entityShown("C", at(10))).toBe(true);
    expect(replay.entityShown("A", at(0))).toBe(true);
    expect(replay.entityShown("X", at(-100))).toBe(true);
  });

  it("a forward move crosses the events between, in order; a move back crosses none", () => {
    expect(replay.crossed(at(0), at(10)).map((each) => each.id)).toEqual(["f2", "f2b"]);
    expect(replay.crossed(at(0) - 1, at(30)).map((each) => each.id)).toEqual([
      "f1",
      "f2",
      "f2b",
      "f3",
    ]);
    expect(replay.crossed(at(30), at(0))).toEqual([]);
    expect(replay.crossed(at(10), at(10))).toEqual([]);
  });

  it("has no domain without a dated event", () => {
    const undated = createReplay([event("u", "A", "B", null)]);
    expect(undated.domain).toBeNull();
    expect(undated.shownAt(at(0))).toBe(0);
    expect(undated.isShown("u", at(0))).toBe(true);
  });

  it("replays the launch desk's flows: the end shows them all, the start only the first moment", async () => {
    const { current } = projectOperation(buildIndex(await generateLaunchDesk(1)));
    const flows = [...current.flows.values()];
    const replay = createReplay(flows);
    const dated = flows.filter((flow) => flow.time !== null).length;
    expect(replay.order).toHaveLength(dated);
    const [start, end] = replay.domain ?? [0, 0];
    expect(replay.shownAt(end)).toBe(dated);
    expect(replay.shownAt(start)).toBe(flows.filter((flow) => flow.time === start).length);
    // Seeking back and forth agrees with a scan.
    const middle = start + (end - start) / 2;
    expect(replay.shownAt(middle)).toBe(
      flows.filter((flow) => flow.time !== null && flow.time <= middle).length,
    );
  });
});
