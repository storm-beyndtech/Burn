import { AgentRun } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { describe, expect, it } from "vitest";
import { callNode, callsBetween, type RollupSum, rollup } from "../src/views/WaterfallView/rollup";

const call = (change: Partial<AgentRun> = {}): AgentRun => ({
  id: "call-1",
  run: "run-1",
  tool: "chain_history",
  start: "2026-11-27T12:59:59Z",
  end: "2026-11-27T13:00:01Z",
  cost: { credits: 10, usd: null },
  result: "ok",
  receipts: [],
  producedIds: [],
  request: "{}",
  ...change,
});

describe("rollup", () => {
  it("adds up nothing for no calls", () => {
    expect(rollup([])).toEqual({
      total: { calls: 0, credits: 0, usd: 0, unpriced: 0, time: 0 },
      byTool: [],
      byResult: [],
      byHour: [],
    });
  });

  it("puts the dearest tool first, and equal ones by name", () => {
    const { byTool } = rollup([
      call({ tool: "case_notes", cost: { credits: 0, usd: 0 } }),
      call({ tool: "case_entities", cost: { credits: 0, usd: 0 } }),
      call(),
    ]);
    expect(byTool.map((row) => row.key)).toEqual(["chain_history", "case_entities", "case_notes"]);
  });

  it("counts a call in the UTC hour it started in, whatever its offset", () => {
    const { byHour } = rollup([call(), call({ start: "2026-11-27T13:30:00+01:00" })]);
    expect(byHour).toHaveLength(1);
    expect(byHour[0]?.key).toBe(Date.parse("2026-11-27T12:00:00Z"));
  });

  it("says how many calls have no price, instead of counting them as free", () => {
    const { total } = rollup([call(), call({ cost: { credits: 5, usd: 0.25 } })]);
    expect(total).toMatchObject({ credits: 15, usd: 0.25, unpriced: 1 });
  });

  it("orders the results from done to refused", () => {
    const { byResult } = rollup([
      call({ result: "refused", reason: "budget" }),
      call({ result: "cached" }),
      call(),
    ]);
    expect(byResult.map((row) => row.key)).toEqual(["ok", "cached", "refused"]);
  });

  it("has a total equal to the file's sum, and groups that add up to it", async () => {
    const files = await generateLaunchDesk(1);
    const calls = (files.find((file) => file.path === "agent-runs.jsonl")?.content ?? "")
      .trimEnd()
      .split("\n")
      .map((line) => AgentRun.parse(JSON.parse(line)));
    const { total, byTool, byResult, byHour } = rollup(calls);
    expect(total.calls).toBe(calls.length);
    expect(total.credits).toBe(calls.reduce((sum, { cost }) => sum + cost.credits, 0));
    expect(total.credits).toBeGreaterThan(0);
    for (const rows of [byTool, byResult, byHour] as readonly (readonly RollupSum[])[]) {
      for (const field of ["calls", "credits", "usd", "unpriced", "time"] as const) {
        expect(rows.reduce((sum, row) => sum + row[field], 0)).toBeCloseTo(total[field], 6);
      }
    }
  });
});

describe("callsBetween", () => {
  const early = call({ id: "early", start: "2026-11-27T10:00:00Z", end: "2026-11-27T10:05:00Z" });
  const late = call({ id: "late" });
  const at = (time: string) => Date.parse(`2026-11-27T${time}Z`);

  it("puts every call in the order it started when there is no window", () => {
    expect(callsBetween([late, early], null)).toEqual([early, late]);
  });

  it("keeps a call that was still running when the window opened", () => {
    expect(callsBetween([late, early], [at("10:04:00"), at("11:00:00")])).toEqual([early]);
    expect(callsBetween([late, early], [at("10:06:00"), at("11:00:00")])).toEqual([]);
  });

  it("names a call as the timeline does", () => {
    expect(callNode(late)).toBe("run:late");
  });
});
