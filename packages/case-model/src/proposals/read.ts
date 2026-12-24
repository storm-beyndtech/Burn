import type { CaseFile } from "../graph/index";
import { Proposal, ProposalReview } from "./proposal";

const FOLDER = "proposals/";
const REVIEW = ".review.json";

export const proposalPath = (id: string) => `${FOLDER}${id}.json`;
export const reviewPath = (id: string) => `${FOLDER}${id}${REVIEW}`;

export interface ReviewedProposal {
  proposal: Proposal;
  /** The person's decision, or null while it waits for one. */
  review: ProposalReview | null;
}

export interface Proposals {
  /** By id, so a run's proposals stand in the order it made them. */
  proposals: readonly ReviewedProposal[];
  /** Files in `proposals/` that can't be read as what they should be. Never dropped quietly. */
  problems: readonly { path: string; why: string }[];
}

/** The case's proposals, with what was decided on each. */
export function readProposals(files: readonly CaseFile[]): Proposals {
  const found = new Map<string, Proposal>();
  const reviews = new Map<string, ProposalReview>();
  const problems: { path: string; why: string }[] = [];
  for (const { path, content } of files) {
    if (!path.startsWith(FOLDER) || !path.endsWith(".json")) continue;
    let value: unknown;
    try {
      value = JSON.parse(content);
    } catch {
      problems.push({ path, why: "isn't JSON" });
      continue;
    }
    const isReview = path.endsWith(REVIEW);
    const read = isReview ? ProposalReview.safeParse(value) : Proposal.safeParse(value);
    if (!read.success) {
      const issue = read.error.issues[0];
      const field = issue?.path.join(".");
      problems.push({ path, why: `${field ? `${field}: ` : ""}${issue?.message}` });
      continue;
    }
    const id = "proposal" in read.data ? read.data.proposal : read.data.id;
    if (path !== (isReview ? reviewPath(id) : proposalPath(id))) {
      problems.push({ path, why: `is named for another proposal than ${id}` });
      continue;
    }
    if ("proposal" in read.data) reviews.set(id, read.data);
    else found.set(id, read.data);
  }
  for (const [id, review] of reviews) {
    const run = found.get(id)?.run;
    if (run === review.run) continue;
    reviews.delete(id);
    const why = run ? "names another run than its proposal" : "reviews a proposal the case lacks";
    problems.push({ path: reviewPath(id), why });
  }
  return {
    proposals: [...found.values()]
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .map((proposal) => ({ proposal, review: reviews.get(proposal.id) ?? null })),
    problems,
  };
}
