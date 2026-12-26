import { describe, expect, it } from "vitest";
import { languageOf } from "../src/CodeViewer";
import { gunzip, isGzip } from "../src/gunzip";

const gzip = async (text: string) =>
  new Uint8Array(
    await new Response(
      new Blob([text]).stream().pipeThrough(new CompressionStream("gzip")),
    ).arrayBuffer(),
  );
const text = '{"slot": 12345678901234567890}\n';

describe("gunzip", () => {
  it("gives back the file inside, every byte of it", async () => {
    const inside = await gunzip(await gzip(text.repeat(5000)));
    expect(new TextDecoder().decode(inside)).toBe(text.repeat(5000));
  });

  it("says so for one cut short, and for one that isn't gzip", async () => {
    for (const bytes of [(await gzip(text)).subarray(0, 20), new TextEncoder().encode(text)])
      await expect(gunzip(bytes)).rejects.toThrow("It couldn't be unpacked");
  });

  it("knows one by its ending, and what is inside by the ending before", () => {
    expect([isGzip("a.json.GZ"), isGzip("gz.json")]).toEqual([true, false]);
    expect([languageOf("a.json.gz"), languageOf("a.csv.gz")]).toEqual(["json", "text"]);
  });
});
