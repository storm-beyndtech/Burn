// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { buildIndex, type CaseIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { type ContractView, readMarked, selectionContract } from "../../../test/contract";
import { projectProof } from "../../projections/proof";
import { createSelectionStore, type SelectionStore, selection } from "../../store/selection";
import { ProofView, type ProofViewProps } from "./ProofView";

const HYP = "hypothesis:HYP-001";
const OBS = "observation:OBS-024";

let index: CaseIndex;
let bare: CaseIndex;
beforeAll(async () => {
  // jsdom has no layout; the scroll area only needs something to observe with.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const files = await generateLaunchDesk(1);
  index = buildIndex(files);
  bare = buildIndex(files.filter((file) => file.path === "00_CASE.md"));
}, 60_000);

afterEach(() => {
  cleanup();
  act(() => selection.getState().reset());
});

function setup(props: Partial<ProofViewProps> = {}, store = createSelectionStore()) {
  render(<ProofView index={index} store={store} {...props} />);
  return store;
}
const node = (id: string) => {
  const found = [...document.querySelectorAll<HTMLElement>("[data-node-id]")].find(
    (each) => each.dataset.nodeId === id,
  );
  if (!found) throw new Error(`the view shows no ${id}`);
  return found;
};
const proofOf = (id: string) => {
  const proof = projectProof(index).byId.get(id);
  if (!proof) throw new Error(`no proof for ${id}`);
  return proof;
};

describe("ProofView", () => {
  it("lists every hypothesis and claim, each tier's claims in a list of their own", () => {
    setup();
    const proofs = projectProof(index).proofs;
    expect(document.querySelectorAll("[data-node-id]")).toHaveLength(proofs.length);
    for (const tier of ["observed", "derived", "hypothesis"]) {
      const some = proofs.filter((p) => p.kind === "claim" && p.tier === tier);
      if (some.length === 0) continue;
      const list = screen.getByRole("region", { name: new RegExp(`^Claims · ${tier}`, "i") });
      expect(within(list).getAllByRole("button")).toHaveLength(some.length);
    }
  });

  it("opens a proof with both sides apart, and goes back with the focus kept", () => {
    const store = setup();
    fireEvent.click(node(HYP));
    expect(store.getState().selectedIds).toEqual([HYP]);
    const rows = (name: RegExp) =>
      within(screen.getByRole("region", { name })).getAllByTestId("proof-evidence");
    expect(rows(/^For · Observed/)).toHaveLength(3);
    expect(rows(/^Against · Observed/)).toHaveLength(4);
    const back = screen.getByRole("button", { name: "All claims" });
    expect(back).toHaveFocus();
    fireEvent.click(back);
    expect(node(HYP)).toHaveFocus();
  });

  it("selects evidence without leaving the proof, and its receipts together", () => {
    const store = setup({ state: { subject: HYP } });
    fireEvent.click(node(OBS));
    expect(store.getState().selectedIds).toEqual([OBS]);
    expect(screen.getByTestId("proof-tree")).toBeInTheDocument();
    const evidence = proofOf(HYP)
      .groups.flatMap((g) => g.evidence)
      .find(({ id }) => id === OBS);
    const row = node(OBS).closest("li") as HTMLElement;
    const receipts = row.querySelector("[data-receipts]") as HTMLElement;
    expect(receipts).toHaveTextContent(/4 of 6 receipts in the case/);
    fireEvent.click(receipts);
    expect(store.getState().selectedIds).toEqual(evidence?.receipts);
  });

  it("colours evidence that holds against the subject apart from evidence for it", () => {
    setup({ state: { subject: HYP } });
    const tones = (name: RegExp) =>
      within(screen.getByRole("region", { name }))
        .getAllByTestId("proof-evidence")
        .map((row) => row.dataset.tone);
    expect(tones(/^Against/)).toContain("against");
    expect(tones(/^Against/)).not.toContain("for");
  });

  it("shows a missing receipt as a gap, by what the claim cites", () => {
    const broken = projectProof(index).proofs.find(
      (p) => p.kind === "claim" && p.groups[0]?.tier === null,
    );
    if (!broken) throw new Error("the launch desk has claims with a missing receipt");
    setup({ state: { subject: broken.id } });
    const [first] = screen.getAllByTestId("proof-evidence");
    expect(first).toHaveTextContent("Not in the case");
    expect(first).toHaveTextContent(broken.groups[0]?.evidence[0]?.missing[0] as string);
  });

  it("never says verified: burn verify's answers aren't in the index", () => {
    setup();
    expect(document.body.textContent).not.toMatch(/verif/i);
    fireEvent.click(node(HYP));
    expect(document.body.textContent).not.toMatch(/verif/i);
  });

  it("follows a hypothesis or claim picked elsewhere, and stays for anything else", () => {
    const store = setup();
    act(() => store.getState().select([OBS]));
    expect(screen.queryByTestId("proof-tree")).toBeNull();
    act(() => store.getState().select([HYP]));
    expect(screen.getByTestId("proof-tree")).toBeInTheDocument();
    act(() => store.getState().clearSelection());
    expect(screen.getByTestId("proof-tree")).toBeInTheDocument();
  });

  it("gives its host each subject it opens", () => {
    const onStateChange = vi.fn();
    setup({ onStateChange });
    fireEvent.click(node(HYP));
    fireEvent.click(screen.getByRole("button", { name: "All claims" }));
    expect(onStateChange.mock.calls).toEqual([[{ subject: HYP }], [{ subject: null }]]);
  });

  it("lists everything when the host's subject isn't in the case", () => {
    setup({ state: { subject: "hypothesis:gone" } });
    expect(screen.getByTestId("proof-view")).toHaveAttribute("data-state", "default");
    expect(screen.queryByTestId("proof-tree")).toBeNull();
  });

  it("says when it is loading, empty or can't be read, and takes a class name", () => {
    const view = () => screen.getByTestId("proof-view");
    const { rerender } = render(<ProofView index={null} className="mine" />);
    expect(view()).toHaveClass("mine");
    expect(view()).toHaveAttribute("aria-busy", "true");
    rerender(<ProofView index={bare} />);
    expect(view()).toHaveTextContent("This case has no hypotheses or claims yet.");
    rerender(<ProofView index={index} error="row 12 is broken" />);
    expect(screen.getByRole("alert")).toHaveTextContent("row 12 is broken");
  });
});

// Two proof panels on one store (a split, or a popout) agree, by the views' shared contract.
const panel = (name: string): ContractView => ({
  name,
  mount(store: SelectionStore, container: HTMLElement) {
    render(<ProofView index={index} store={store} state={{ subject: HYP }} />, { container });
    const button = (id: string) => container.querySelector(`[data-node-id="${id}"]`) as HTMLElement;
    return {
      select: (id) => fireEvent.click(button(id)),
      hover: (id) => {
        if (id) fireEvent.pointerEnter(button(id));
        else fireEvent.pointerLeave(button(OBS));
      },
      selected: () => readMarked(container, "aria-pressed"),
      hovered: () => readMarked(container, "data-hovered")[0] ?? null,
    };
  },
});
selectionContract(panel("the proof"), panel("a second proof"), [OBS, "observation:OBS-010"]);
