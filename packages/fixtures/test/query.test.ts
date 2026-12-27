import { buildIndex, createQueryApi, type EdgeFilter, type Reach } from "@burn/case-model";
import { beforeAll, describe, expect, it } from "vitest";
import { generateLaunchDesk } from "../scripts/generate";

// BW-04-14 on the launch desk: a depth-2 neighbourhood with filters answers within 20ms
// (08-guardrails) when the answer is capped at what a view can draw. The desk wallet pays every
// other wallet, so depth 2 from any wallet is nearly the whole case: uncapped, that answer is
// some 117,000 edges, and no query returns it in 20ms. The cap keeps the nearest edges and says
// when it stopped.

/**
 * The test process's CPU time in milliseconds: the query's own work, whatever else the machine does.
 * A busy machine still slows that work, since cores share their caches and their threads, so this
 * file runs after every other test and on its own (BW-10-09). BW-04-16's benchmark measures wall
 * time on CI, where nothing else runs.
 */
const cpu = (globalThis as unknown as { process: { cpuUsage(): { user: number; system: number } } })
  .process;
const clock = {
  now() {
    const used = cpu.cpuUsage();
    return (used.user + used.system) / 1000;
  },
};
const LIMIT = 2_000;
const filters: Reach & EdgeFilter = {
  depth: 2,
  limit: LIMIT,
  kinds: ["funds", "pays-fee-for", "signs", "cosigns", "wikilink", "mentions"],
  tiers: ["observed"],
};

let index: ReturnType<typeof buildIndex>;
beforeAll(async () => {
  index = buildIndex(await generateLaunchDesk(1));
}, 60_000);

describe("the launch-desk queries", () => {
  it("answer a capped depth-2 neighbourhood with filters within 20ms", () => {
    const api = createQueryApi(index);
    const { graph } = index;
    const linked = graph.filterNodes((id) => graph.degree(id) > 0);
    const hub = linked.reduce((best, id) => (graph.degree(id) > graph.degree(best) ? id : best));
    // About 600 nodes spread over the case, every kind in its share (most are transactions, each
    // linked to the wallet that paid its fee), and the hub.
    const step = Math.max(1, Math.floor(linked.length / 600));
    const sample = [hub, ...linked.filter((_, position) => position % step === 0)];
    // The first pass warms the engine and orders the hub's edges once, as an open case would.
    for (const id of sample) api.neighbours(id, filters);
    // Each node's best of three.
    const times = sample.map((id) => {
      let best = Number.POSITIVE_INFINITY;
      for (let run = 0; run < 3; run++) {
        const started = clock.now();
        api.neighbours(id, filters);
        best = Math.min(best, clock.now() - started);
      }
      return best;
    });
    times.sort((a, b) => a - b);
    const p95 = times[Math.floor(times.length * 0.95)] ?? 0;
    expect(sample.length).toBeGreaterThan(400);
    expect(p95).toBeLessThan(20);

    const fromHub = api.neighbours(hub, filters);
    expect(fromHub.edges).toHaveLength(LIMIT);
    expect(fromHub.truncated).toBe(true);
  }, 60_000);
});
