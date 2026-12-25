import { describe, expect, it } from "vitest";
import { fileGlyph } from "../src";

describe("fileGlyph", () => {
  it.each([
    ["00_CASE.md", "note"],
    ["data/derived/transfers.csv", "table"],
    ["agent-runs.jsonl", "data"],
    ["queries/dune/Q-1.SQL", "script"],
    ["evidence/screen.PNG", "picture"],
  ])("knows %s by its ending", (path, glyph) => {
    expect(fileGlyph(path)).toBe(glyph);
  });

  it("knows a receipt by where it is, and not the response beside it", () => {
    const digest = "0a".repeat(32);
    expect(fileGlyph(`receipts/${digest}.json`)).toBe("receipt");
    expect(fileGlyph(`receipts/${digest}.response.json`)).toBe("data");
    expect(fileGlyph(`old/receipts/${digest}.json`)).toBe("data");
  });

  it.each(["LICENSE", ".gitignore", "data.d/plain", "x.constructor", "archive.zip"])(
    "calls %s a plain file",
    (path) => {
      expect(fileGlyph(path)).toBe("file");
    },
  );
});
