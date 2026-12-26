// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  forgetEnvelope,
  parseEnvelope,
  readEnvelope,
  SCHEMA,
  writeEnvelope,
} from "../src/layout/envelope";
import { followTheme } from "../src/layout/popout";

const kept = {
  schema: SCHEMA,
  dockview: { grid: {}, panels: { map: { contentComponent: "map" } } },
  hidden: [{ view: "graph", group: "1", index: 1 }],
  lifted: { timeline: { group: "2", index: 0, height: 101 } },
};

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("a case's layout between visits", () => {
  it("comes back as it was, for its own case only", () => {
    writeEnvelope("one", kept);
    expect(readEnvelope("one")).toEqual(kept);
    expect(readEnvelope("two")).toBeUndefined();
    forgetEnvelope("one");
    expect(readEnvelope("one")).toBeUndefined();
  });

  it.each([
    ["nothing", ""],
    ["half a file", JSON.stringify(kept).slice(0, 40)],
    ["another thing", "[]"],
    ["no layout in it", JSON.stringify({ ...kept, dockview: null })],
    ["a list that isn't one", JSON.stringify({ ...kept, hidden: [{ view: 1 }] })],
    ["a place that isn't one", JSON.stringify({ ...kept, lifted: { map: { group: "1" } } })],
    ["a version still to come", JSON.stringify({ ...kept, schema: SCHEMA + 1 })],
    ["no version", JSON.stringify({ ...kept, schema: undefined })],
  ])("is left alone when it is %s", (_, text) => {
    expect(parseEnvelope(text)).toBeUndefined();
  });

  it("does without storage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("off");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    expect(() => writeEnvelope("one", kept)).not.toThrow();
    expect(readEnvelope("one")).toBeUndefined();
  });
});

describe("a window of its own", () => {
  it("wears the theme, and follows it until it closes", async () => {
    const from = document.createElement("html");
    const to = document.createElement("html");
    from.dataset.theme = "burn-dark";
    from.style.setProperty("--text", "white");
    const stop = followTheme(from, to);
    expect(to.dataset.theme).toBe("burn-dark");
    expect(to.style.getPropertyValue("--text")).toBe("white");
    from.dataset.theme = "rugburn-light";
    await vi.waitFor(() => expect(to.dataset.theme).toBe("rugburn-light"));
    stop();
    from.dataset.theme = "burn-dark";
    await new Promise((resolve) => setTimeout(resolve));
    expect(to.dataset.theme).toBe("rugburn-light");
  });
});
