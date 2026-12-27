import { describe, expect, it } from "vitest";
import { AgentRun } from "../src";

// The log burn-mcp's own test writes and checks in (BW-10-05), read with the schema the app uses.
interface Fs {
  readFileSync(path: object, encoding: "utf8"): string;
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: "node:fs"): Fs } }
).process.getBuiltinModule("node:fs");
const URLCtor = (globalThis as unknown as { URL: new (path: string, base: string) => object }).URL;
const log = new URLCtor(
  "../../../crates/burn-mcp/tests/run-log/agent-runs.jsonl",
  (import.meta as unknown as { url: string }).url,
);

describe("the harness's run log", () => {
  const lines = fs.readFileSync(log, "utf8").trimEnd().split("\n");

  it("matches the agent-runs schema on every line, whatever the result", () => {
    const calls = lines.map((line) => AgentRun.parse(JSON.parse(line)));
    expect(calls.map((call) => call.result)).toEqual([
      "ok",
      "ok",
      "cached",
      "error",
      "refused",
      "refused",
      "ok",
      "ok",
    ]);
    expect(new Set(calls.map((call) => call.id)).size).toBe(calls.length);
    expect(new Set(calls.map((call) => call.run)).size).toBe(1);
  });

  it("holds its requests and answers as JSON", () => {
    for (const line of lines) {
      const call = AgentRun.parse(JSON.parse(line));
      expect(() => JSON.parse(call.request)).not.toThrow();
      expect(() => JSON.parse(call.response ?? "")).not.toThrow();
    }
  });
});
