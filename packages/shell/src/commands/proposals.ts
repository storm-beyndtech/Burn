import {
  type CaseFile,
  type CaseIndex,
  type Decision,
  type Proposal,
  type Receipt,
  reviewProposal,
} from "@burn/case-model";
import type { Command } from "../registries/commands";

/** What the commands need from the app: which proposal is open, the case, and a way to save. */
export interface ProposalDesk {
  /** The one proposal the person has open, while it still waits for a decision. */
  selected(): Proposal | null;
  index(): CaseIndex;
  /** The case's receipts by digest. */
  receipts(): ReadonlyMap<string, Receipt>;
  /** Adds files to the case. */
  save(files: readonly CaseFile[]): void | Promise<void>;
  /** Tells the person why a decision couldn't be made. */
  refuse(why: string): void;
  now?(): Date;
}

/** The context key that says a waiting proposal is open. */
export const PROPOSAL_OPEN = "proposalOpen";

/**
 * The default keys, for the keybinding service (BW-07-05) to take up. Each takes a modifier, so a
 * stray key never decides anything, and there's no "accept all": each is read on its own.
 */
export const PROPOSAL_KEYS = [
  { key: "Mod+Enter", command: "proposal.accept", when: PROPOSAL_OPEN },
  { key: "Mod+Backspace", command: "proposal.reject", when: PROPOSAL_OPEN },
] as const;

/** BW-10-06: accept or reject the open proposal (ADR-026). */
export function proposalCommands(desk: ProposalDesk): readonly Command[] {
  const decide = (decision: Decision["decision"]) => async () => {
    const proposal = desk.selected();
    if (!proposal) return;
    const at = (desk.now?.() ?? new Date()).toISOString();
    const result = reviewProposal(
      proposal,
      { decision, at },
      { receipts: desk.receipts(), index: desk.index() },
    );
    if (result.ok) await desk.save(result.files);
    else desk.refuse(result.why);
  };
  return [
    {
      id: "proposal.accept",
      title: "Accept proposal",
      category: "Agent",
      when: PROPOSAL_OPEN,
      run: decide("accepted"),
    },
    {
      id: "proposal.reject",
      title: "Reject proposal",
      category: "Agent",
      when: PROPOSAL_OPEN,
      run: decide("rejected"),
    },
  ];
}
