import { buildIndex, importFlowCase, snapshotIndex } from "@burn/case-model";
import type { CaseMessage } from "./case";

/** Reads one local case file from the dev server and posts back its index (local-case.ts). */
const scope = globalThis as unknown as {
  postMessage(message: CaseMessage): void;
  addEventListener(type: "message", listener: (event: { data: string }) => void): void;
};

async function load(name: string): Promise<CaseMessage> {
  try {
    const answer = await fetch(`/local-case/${name}.json`);
    if (!answer.ok) throw new Error(await answer.text());
    const files = importFlowCase(await answer.json());
    const index = buildIndex(files);
    // Every row is a receipt: a case that lost one would show less than it holds, and not say so.
    const [problem] = index.problems;
    if (problem)
      throw new Error(`${problem.source.file}:${problem.source.line}: ${problem.message}`);
    const encoder = new TextEncoder();
    return {
      type: "loaded",
      snapshot: snapshotIndex(index),
      runs: [],
      files: Object.fromEntries(files.map(({ path, content }) => [path, encoder.encode(content)])),
    };
  } catch (error) {
    return { type: "failed", message: error instanceof Error ? error.message : String(error) };
  }
}

scope.addEventListener("message", ({ data }) => {
  void load(data).then((message) => scope.postMessage(message));
});
