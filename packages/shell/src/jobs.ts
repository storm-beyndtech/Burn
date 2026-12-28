import type { CaseIndex } from "@burn/case-model";
import { type Job, jobsOf } from "@burn/viz";

/** Every wallet's job, worked out once for a case. */
const known = new WeakMap<CaseIndex, Map<string, Job>>();
export function jobsIn(index: CaseIndex): Map<string, Job> {
  let jobs = known.get(index);
  if (!jobs) {
    const links: { from: string; to: string }[] = [];
    index.graph.forEachEdge((_edge, { kind }, from, to) => {
      if (kind === "funds") links.push({ from, to });
    });
    jobs = jobsOf([...(index.nodesByKind.get("wallet") ?? [])], links);
    known.set(index, jobs);
  }
  return jobs;
}
