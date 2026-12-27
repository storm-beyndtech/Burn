import { describe, expect, it } from "vitest";
import { briefName, type Dot, fitNames, NAMES_CLOSE, type NameCandidate, namesAt } from "./names";

const at = (id: string, x: number, y: number, label = `${id} a long title`): NameCandidate => ({
  id,
  x,
  y,
  r: 5,
  label,
  brief: briefName(label),
});
const namesFor = (all: NameCandidate[], ratio = 1, dots: Dot[] = []) =>
  Object.fromEntries(fitNames(all, { ratio, size: 10, dots }));

describe("fitNames", () => {
  it("writes a name whole in the open", () => {
    expect(namesFor([at("a", 0, 0), at("b", 0, 60)])).toEqual({ a: "whole", b: "whole" });
  });

  it("writes it brief where the whole one would touch another", () => {
    // 80px to the right, there is a name already.
    expect(namesFor([at("b", 90, 0), at("a", 0, 0)])).toEqual({ b: "whole", a: "brief" });
  });

  it("leaves it out where even the brief one would, the less important one", () => {
    expect(namesFor([at("a", 0, 0), at("b", 20, 4)])).toEqual({ a: "whole" });
  });

  it("covers no dot about as large as its own, and lets a smaller one go under", () => {
    // Under the end of the whole name, and clear of the brief one.
    const far: Dot = { id: "b", x: 90, y: 0, r: 5 };
    expect(namesFor([at("a", 0, 0)], 1, [far])).toEqual({ a: "brief" });
    const near: Dot = { ...far, x: 30 };
    expect(namesFor([at("a", 0, 0)], 1, [near])).toEqual({});
    expect(namesFor([at("a", 0, 0)], 1, [{ ...near, r: 3 }])).toEqual({ a: "whole" });
    // Its own dot is not in its way, and the one under the pointer is always named.
    expect(namesFor([at("a", 0, 0)], 1, [{ ...near, id: "a" }])).toEqual({ a: "whole" });
    expect(namesFor([{ ...at("a", 0, 0), must: true }], 1, [near])).toEqual({ a: "whole" });
  });

  it("writes no name whole from afar, but the one under the pointer", () => {
    const all = [at("a", 0, 0), { ...at("b", 0, 60), must: true }];
    expect(namesFor(all, 2)).toEqual({ a: "brief", b: "whole" });
  });

  it("makes room for the one under the pointer first, wherever it comes", () => {
    expect(namesFor([at("a", 0, 0), { ...at("b", 10, 2), must: true }])).toEqual({ b: "whole" });
  });
});

describe("briefName", () => {
  it("shortens a title, and leaves an address and an ID alone", () => {
    expect(briefName("Kraken hot wallet")).toBe("Kraken ho…");
    expect(briefName("7xKX…3fQp")).toBe("7xKX…3fQp");
    expect(briefName("WAL-001")).toBe("WAL-001");
  });
});

describe("namesAt", () => {
  it("tries more names the closer the camera", () => {
    expect(namesAt(4)).toBeLessThan(namesAt(1));
    expect(namesAt(1)).toBeLessThan(namesAt(0.5));
    expect(namesAt(0.02)).toBe(NAMES_CLOSE);
  });
});
