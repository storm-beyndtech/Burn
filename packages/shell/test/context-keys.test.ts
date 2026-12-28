import { expect, it } from "vitest";
import { type ContextKeys, holds } from "../src/context-keys";

const now: ContextKeys = (key) =>
  ({ hasSelection: true, mobile: false, "view.map": "shown", theme: "burn-dark" })[key];

it.each([
  [undefined, true],
  ["hasSelection", true],
  ["!hasSelection", false],
  ["mobile", false],
  ["nobodyKnowsThis", false],
  ["!nobodyKnowsThis", true],
  ["view.map == shown", true],
  ["view.map != shown", false],
  ["view.map == hidden", false],
  ["theme != rugburn-light", true],
  ["hasSelection && !mobile && view.map == shown", true],
  ["hasSelection && mobile", false],
])("%s is %s", (when, is) => {
  expect(holds(when, now)).toBe(is);
});

it.each(["", "a || b", "!a == b", "a &&", "a = b"])("throws on %j, which it can't read", (when) => {
  expect(() => holds(when, now)).toThrow("isn't a when clause");
});
