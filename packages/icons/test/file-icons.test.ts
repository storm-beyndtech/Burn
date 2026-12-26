import { describe, expect, it } from "vitest";
import { fileLook, seti } from "../src";

describe("fileLook", () => {
  it.each([
    ["00_CASE.md", "markdown", "blue"],
    ["README.md", "info", "blue"],
    ["data/derived/transfers.csv", "table", "green"],
    ["agent-runs.jsonl", "json", "yellow"],
    ["queries/dune/Q-1.SQL", "database", "pink"],
    ["evidence/screen.PNG", "image", "purple"],
    ["data/raw/page-1.json.gz", "archive", "grey"],
    ["report.pdf", "pdf", "red"],
  ])("knows %s by its name", (path, glyph, hue) => {
    expect(fileLook(path)).toEqual({ glyph, hue });
  });

  it("knows a receipt by where it is, and not the response beside it", () => {
    const digest = "0a".repeat(32);
    expect(fileLook(`receipts/${digest}.json`).glyph).toBe("receipt");
    expect(fileLook(`receipts/${digest}.response.json`).glyph).toBe("json");
    expect(fileLook(`old/receipts/${digest}.json`).glyph).toBe("json");
  });

  it.each([".gitignore", "data.d/plain", "x.constructor", "constructor"])(
    "calls %s a plain file",
    (path) => {
      expect(fileLook(path)).toEqual({ glyph: "file", hue: "plain" });
    },
  );

  it("has a shape for every glyph, each one closed path", () => {
    for (const shape of Object.values(seti)) expect(shape).toMatch(/^M[\d\sMLHVQCZ,.-]+Z$/);
  });
});
