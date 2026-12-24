import { describe, expect, it, vi } from "vitest";

vi.mock("sigma/rendering", () => ({
  pathLoop: () => ({
    name: "loop",
    segments: 32,
    glsl: "vec2 path_loop_position(float t, vec2 source, vec2 target) { return source; }",
    uniforms: [],
    attributes: [],
    spread: {},
  }),
}));

import { cutLoops, LOOP_PIECES, pathLoopPiece } from "./loop";

const link = (id: string, from: string, to: string) => ({ id, from, to, tier: "derived" });

describe("cutLoops", () => {
  it("leaves links between two nodes as they are", () => {
    const links = [link("a", "1", "2"), link("b", "2", "1")];
    expect(cutLoops(links)).toBe(links);
  });

  it("cuts a link from a node to itself into pieces that follow each other round", () => {
    const [plain, ...pieces] = cutLoops([link("a", "1", "2"), link("b", "1", "1")]);
    expect(plain).toEqual(link("a", "1", "2"));
    expect(pieces).toHaveLength(LOOP_PIECES);
    expect(new Set(pieces.map(({ id }) => id)).size).toBe(LOOP_PIECES);
    expect(pieces[0]).toMatchObject({ id: "b", from: "1", to: "1", tier: "derived", loopFrom: 0 });
    expect(pieces.at(-1)).toMatchObject({ loopTo: 1, loopAfter: 0 });
    pieces.forEach(({ loopFrom, loopTo, loopBefore, loopAfter }, at) => {
      expect(loopTo).toBeGreaterThan(loopFrom as number);
      expect(loopTo).toBe(pieces[at + 1]?.loopFrom ?? 1);
      expect([loopBefore, loopAfter]).toEqual([at, LOOP_PIECES - 1 - at]);
    });
  });

  it("puts several loops on one node round each other", () => {
    const pieces = cutLoops([link("a", "1", "1"), link("b", "1", "1"), link("c", "2", "2")]);
    const radius = (id: string) => pieces.find((piece) => piece.id === id)?.loopRadius ?? 0;
    expect(radius("b")).toBeGreaterThan(radius("a"));
    expect(radius("c")).toBe(radius("a"));
  });
});

describe("pathLoopPiece", () => {
  // sigma gives every link the vertices of the most detailed path: one curve here and each of the
  // graph's links costs sixteen times as much to draw.
  it("is a single segment, like a straight link", () => {
    expect(pathLoopPiece().segments).toBe(1);
    expect(pathLoopPiece().glsl).toContain("vec2 whole_loop_position");
  });
});
