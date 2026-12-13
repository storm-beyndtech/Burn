import { expect, test } from "vitest";
import { step, transition } from "../src/machines/folder-machine";

test("late reads cannot replace the current selection or revive a closed vault", () => {
  const first = ["notes", "draft.md"];
  const second = ["notes", "draft.md"];
  const pending = transition({ status: "loading", path: first }, { type: "open", path: second });
  const oldResult = {
    type: "loaded" as const,
    path: first,
    content: { type: "unsupported" as const },
  };
  expect(transition(pending, oldResult)).toBe(pending);
  expect(transition(pending, { type: "failed", path: second })).toEqual({
    status: "failed",
    path: second,
  });
  expect(transition(pending, { ...oldResult, path: second })).toEqual({
    status: "ready",
    path: second,
    content: { type: "unsupported" },
  });
  const closed = transition(pending, { type: "dispose" });
  expect(transition(closed, { ...oldResult, path: second })).toBe(closed);
});

// Added in Burn (BW-04-07): the effects `step` returns.
test("step reads what was opened, releases on dispose, and runs nothing for a refused event", () => {
  const path = ["notes", "draft.md"];
  const opened = step({ status: "disposed" as const }, { type: "open", path });
  expect(opened.effects).toEqual([]);
  const loading = step({ status: "failed" as const, path: ["a.md"] }, { type: "open", path });
  expect(loading.effects).toEqual([{ type: "read", path }]);
  const stale = step(loading.state, {
    type: "loaded",
    path: ["notes", "draft.md"],
    content: { type: "unsupported" },
  });
  expect(stale).toEqual({ state: loading.state, effects: [] });
  const ready = step(loading.state, { type: "loaded", path, content: { type: "unsupported" } });
  expect(ready.effects).toEqual([]);
  expect(step(ready.state, { type: "dispose" }).effects).toEqual([{ type: "release" }]);
});
