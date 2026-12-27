import { buildIndex, type Proposal, type Receipt } from "@burn/case-model";
import { describe, expect, it, vi } from "vitest";
import { PROPOSAL_KEYS, type ProposalDesk, proposalCommands } from "../src/commands/proposals";
import { createCommandsRegistry } from "../src/registries/commands";

const digest = `sha256:${"0f".repeat(32)}`;
const proposal: Proposal = {
  version: 1,
  id: "PRP-a-001",
  run: "run-a",
  tier: "hypothesis",
  statement: "One wallet runs both.",
  confidence: 0.4,
  subjects: [],
  receipts: [digest],
  createdAt: "2026-12-27T12:00:00Z",
};
const receipt = { method: "getAccountInfo", params: [] } as unknown as Receipt;

function setup(change: Partial<ProposalDesk> = {}) {
  const save = vi.fn();
  const refuse = vi.fn();
  const commands = createCommandsRegistry(
    proposalCommands({
      selected: () => proposal,
      index: () => buildIndex([]),
      receipts: () => new Map([[digest, receipt]]),
      save,
      refuse,
      now: () => new Date("2026-12-27T13:00:00Z"),
      ...change,
    }),
  );
  return { commands, save, refuse };
}

describe("proposal commands", () => {
  it("each have a default key with a modifier, only while a proposal is open", () => {
    const { commands } = setup();
    expect(PROPOSAL_KEYS.map(({ command }) => command)).toEqual(
      commands.list().map(({ id }) => id),
    );
    for (const { key, when } of PROPOSAL_KEYS) {
      expect(key).toMatch(/^Mod\+/);
      expect(when).toBe("proposalOpen");
    }
    expect(new Set(PROPOSAL_KEYS.map(({ key }) => key)).size).toBe(PROPOSAL_KEYS.length);
  });

  it("accept saves the decision and the record", async () => {
    const { commands, save } = setup();
    await commands.get("proposal.accept")?.run();
    const files = save.mock.calls[0]?.[0] as { path: string; content: string }[];
    expect(files.map(({ path }) => path)).toEqual([
      "proposals/PRP-a-001.review.json",
      "findings/PRP-a-001.md",
    ]);
    expect(JSON.parse(files[0]?.content ?? "")).toMatchObject({
      decision: "accepted",
      at: "2026-12-27T13:00:00.000Z",
    });
  });

  it("reject saves only the decision", async () => {
    const { commands, save } = setup();
    await commands.get("proposal.reject")?.run();
    expect(save.mock.calls[0]?.[0]).toHaveLength(1);
  });

  it("says why when a receipt is missing, and saves nothing", async () => {
    const { commands, save, refuse } = setup({ receipts: () => new Map() });
    await commands.get("proposal.accept")?.run();
    expect(save).not.toHaveBeenCalled();
    expect(refuse).toHaveBeenCalledWith("The case doesn't hold every receipt it cites.");
  });

  it("do nothing with no proposal open", async () => {
    const { commands, save, refuse } = setup({ selected: () => null });
    await commands.get("proposal.accept")?.run();
    await commands.get("proposal.reject")?.run();
    expect(save).not.toHaveBeenCalled();
    expect(refuse).not.toHaveBeenCalled();
  });
});
