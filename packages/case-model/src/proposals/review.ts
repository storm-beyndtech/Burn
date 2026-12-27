import type { CaseFile, CaseIndex } from "../graph/index";
import { nodeId } from "../graph/types";
import type { Receipt } from "../schema/receipt";
import type { Proposal, ProposalReview } from "./proposal";
import { reviewPath } from "./read";

/**
 * BW-10-06: a person's decision on an agent's proposal (ADR-026). Accepting one never makes an
 * observed record. A derived finding becomes a claim that cites its transactions, and a hypothesis
 * becomes an open hypothesis, because an observation is only ever read from the chain (ADR-031).
 */

/** The note an accepted proposal becomes, and the block its claim is in. */
export const findingPath = (id: string) => `findings/${id}.md`;
const CLAIM = "finding";

/** The graph nodes an accepted proposal can be: its hypothesis or its claim. */
export const findingNodes = (id: string): readonly string[] => [
  nodeId.hypothesis(id),
  nodeId.claim(findingPath(id), CLAIM),
];

export interface Decision {
  decision: ProposalReview["decision"];
  /** When the person decided, as an ISO time. */
  at: string;
  reason?: string;
}

/** What a decision writes, or why it can't be made. */
export type ReviewResult =
  | { ok: true; review: ProposalReview; files: readonly CaseFile[] }
  | { ok: false; why: string; missing: readonly string[] };

/**
 * The files a decision adds to the case: its review, and for an accepted proposal the note. It can
 * only be accepted while the case holds every receipt it cites. `receipts` are the case's, by
 * digest, and `index` is asked which transactions the graph knows.
 */
export function reviewProposal(
  proposal: Proposal,
  { decision, at, reason }: Decision,
  { receipts, index }: { receipts: ReadonlyMap<string, Receipt>; index: CaseIndex },
): ReviewResult {
  const cited = proposal.receipts.map((digest) => ({ digest, receipt: receipts.get(digest) }));
  const missing = cited.filter(({ receipt }) => !receipt).map(({ digest }) => digest);
  const accepted = decision === "accepted";
  if (accepted && missing.length > 0)
    return { ok: false, why: "The case doesn't hold every receipt it cites.", missing };
  const record = accepted ? findingPath(proposal.id) : null;
  const review: ProposalReview = {
    version: 1,
    proposal: proposal.id,
    run: proposal.run,
    decision,
    at,
    reason: reason?.trim() || null,
    record,
  };
  const files: CaseFile[] = [
    { path: reviewPath(proposal.id), content: `${JSON.stringify(review, null, 2)}\n` },
  ];
  if (record) files.push({ path: record, content: finding(proposal, at, cited, index) });
  return { ok: true, review, files };
}

/**
 * An agent's words on one line, unable to add a link, an image or a claim of their own: they can
 * repeat a token's name or a memo, and those are written by strangers.
 */
function oneLine(statement: string): string {
  return statement
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\s]+/gu, " ")
    .replace(/\[(?=[[!])/g, "[ ")
    .replace(/!(?=\[)/g, "! ")
    .replace(/[<`]/g, (mark) => (mark === "<" ? "‹" : "'"))
    .trim();
}

function finding(
  proposal: Proposal,
  at: string,
  cited: readonly { digest: string; receipt: Receipt | undefined }[],
  index: CaseIndex,
): string {
  const { id, run, tier, confidence, subjects } = proposal;
  // A transaction the graph has is cited by its signature. One it doesn't have (it failed, so it
  // moved nothing) is named in words: a link would show as a receipt the case lacks.
  const links = cited.flatMap(({ receipt }) => {
    const signature = receipt?.method === "getTransaction" ? receipt.params[0] : undefined;
    const known =
      typeof signature === "string" && index.graph.hasNode(nodeId.tx("solana", signature));
    return known ? [`[[${signature}]]`] : [];
  });
  const statement = oneLine(proposal.statement);
  const isClaim = tier === "derived";
  const lines = [
    "---",
    isClaim ? "type: finding" : "type: hypothesis",
    `id: ${id}`,
    ...(isClaim ? [] : ["status: open", `confidence: ${confidence}`]),
    ...(isClaim || links.length === 0
      ? []
      : ["supports:", ...links.map((link) => `  - "${link}"`)]),
    `run: ${JSON.stringify(run)}`,
    `accepted: ${at}`,
    "---",
    "",
    `# ${id}`,
    "",
    ...(isClaim
      ? [
          `> [!claim derived ${confidence}] ${statement}${links.length ? ` Receipts: ${links.join(" ")}` : ""}`,
          `> ^${CLAIM}`,
        ]
      : [`Hypothesis: ${statement}`]),
    "",
    ...(subjects.length ? ["## About", ...subjects.map((address) => `- ${address}`), ""] : []),
    "## Receipts",
    ...cited.map(({ digest, receipt }) => `- ${digest} (${receipt?.method ?? "not in the case"})`),
    "",
    "Proposed by an agent and accepted by a person. The run is in agent-runs.jsonl.",
    "",
  ];
  return lines.join("\n");
}
