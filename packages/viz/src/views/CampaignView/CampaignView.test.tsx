// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { buildIndex, type CaseIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { type GeneratedCrew, generateCrew } from "@burn/fixtures/crew";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { type ContractView, readMarked, selectionContract } from "../../../test/contract";
import { unsignedTransfers } from "../../../test/unsigned";
import { createSelectionStore, type SelectionStore, selection } from "../../store/selection";
import { CampaignView, type CampaignViewProps, defaultCampaignViewState } from "./CampaignView";

let crew: GeneratedCrew;
let index: CaseIndex;
let desk: CaseIndex;
let backer: string;
let service: string;

const nodeAt = (address: string) => {
  const id = index.graph.findNode((node) => node.includes(address));
  if (!id) throw new Error(`no node for ${address}`);
  return id;
};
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
  crew = await generateCrew(1);
  index = buildIndex(crew.files);
  desk = buildIndex(await generateLaunchDesk(1));
  const labelled = (label: string) =>
    index.graph.findNode((_, node) => node.kind === "wallet" && node.label === label) as string;
  backer = labelled("WAL-001");
  service = labelled("WAL-002");
}, 60_000);

afterEach(() => {
  cleanup();
  act(() => selection.getState().reset());
});

function setup(props: Partial<CampaignViewProps> = {}, store = createSelectionStore()) {
  render(<CampaignView index={index} store={store} {...props} />);
  return store;
}
const summary = () => screen.getByTestId("campaign-summary");
const rows = () => screen.getAllByTestId("campaign-row");
const marks = () => [...document.querySelectorAll<HTMLElement>("[data-mark]")];
const linkOf = (row: HTMLElement | undefined) => row?.lastElementChild?.textContent;
const button = (name: string | RegExp) => screen.getByRole("button", { name });

describe("CampaignView", () => {
  it("says one wallet stands behind 8 of 12 launches, and sets the service aside with its count", () => {
    setup();
    expect(summary()).toHaveTextContent("WAL-001 stands behind 8 of 12 launches · 1 set aside");
    const [first, second, ...others] = screen.getAllByTestId("campaign-wallet");
    expect(others).toHaveLength(0);
    expect(first).toHaveAttribute("data-aside", "false");
    expect(second).toHaveAttribute("data-aside", "true");
    expect(second).toHaveTextContent(/WAL-002.*2 of 12.*likely service, pays 42/);
  });

  it("lists launches in time, each mark with its number of steps", () => {
    setup();
    const drawn = rows().map((row) => row.querySelector("[data-mark]")?.textContent ?? null);
    const truth = [...crew.launches]
      .sort((a, b) => a.time - b.time)
      .map(({ backing, steps }) =>
        backing === "crew" || backing === "service" ? String(steps) : null,
      );
    expect(drawn).toEqual(truth);
  });

  it("tells apart what the case can't show from what isn't shared", () => {
    setup();
    const words = (backing: string) =>
      linkOf(rows()[crew.launches.findIndex((launch) => launch.backing === backing)]);
    expect(words("crew")).toBe("2 steps to WAL-001");
    expect(words("service")).toBe("1 step to WAL-002, set aside");
    expect(words("none")).toBe("no funding on record");
    expect(words("late")).toBe("creator paid only after launch");
  });

  it("says when a launch has no time, no dated funding, or shares nothing", () => {
    // Any 43 base58 letters from A up are a valid address.
    const wallet = (n: number) => ("ABCDEFGHJ"[n - 1] as string).repeat(43);
    const token = (n: number) => `${wallet(n).slice(1)}z`;
    const launches = [
      { mint: token(2), creator: wallet(2) },
      { mint: token(3), creator: wallet(3), created: "2026-06-02T00:00:00Z" },
      { mint: token(4), creator: wallet(4), created: "2026-06-03T00:00:00Z" },
    ];
    const row = (n: number, to: number, time: string) =>
      `${String(n).repeat(87)},${n},${time},${wallet(9)},${wallet(to)},transfer,5000000,${wallet(9)}`;
    setup({
      index: buildIndex([
        { path: "data/derived/launches.json", content: JSON.stringify(launches) },
        {
          path: "data/derived/transfers.csv",
          content: `signature,slot,block_time,source,target,kind,lamports,fee_payer\n${row(5, 3, "")}\n${row(6, 4, "2026-06-01T00:00:00Z")}\n`,
        },
      ]),
    });
    expect(rows().map(linkOf)).toEqual([
      "funding has no dates",
      "nothing shared",
      "launch time not in the case",
    ]);
    expect(rows()[2]).toHaveTextContent("undated");
    expect(summary()).toHaveTextContent("No wallet that counts stands behind more than one of 3");
  });

  it("shows the day alone when that is all the case gives", () => {
    const [creator, funder] = ["B", "C"].map((letter) => letter.repeat(43)) as [string, string];
    const mints = ["D", "E"].map((letter) => letter.repeat(43));
    setup({
      index: buildIndex([
        {
          path: "launches.json",
          content: JSON.stringify(mints.map((mint) => ({ mint, creator, created: "2026-06-02" }))),
        },
        {
          path: "transfers.csv",
          content: `date_time,source,target,sol\n2026-06-01,${funder},${creator},1`,
        },
      ]),
    });
    expect(rows()[0]).toHaveTextContent("2026-06-02");
    const mark = marks().find((each) => each.textContent === "1") as HTMLElement;
    fireEvent.click(mark);
    const reason = screen.getByRole("region", { name: "Transfers behind the mark" });
    expect(reason).toHaveTextContent("on 2026-06-01, no time given");
    expect(reason).toHaveTextContent("on 2026-06-02, no time given");
    expect(reason).not.toHaveTextContent("UTC");
  });

  it("opens a mark's transfers in order, and selects the wallets on the path in every view", () => {
    const store = setup();
    const mark = marks()[0] as HTMLElement;
    fireEvent.click(mark);
    expect(mark).toHaveAttribute("aria-pressed", "true");
    const reason = screen.getByRole("region", { name: "Transfers behind the mark" });
    const steps = within(reason).getAllByTestId("campaign-transfer");
    expect(steps).toHaveLength(2);
    const times = steps.map((step) => step.textContent?.match(/at (.+) UTC/)?.[1] as string);
    expect([...times].sort()).toEqual(times);
    expect(reason).toHaveTextContent(/derived from 2 transfers, smallest [\d.]+ SOL/);
    const { selectedIds } = store.getState();
    expect(selectedIds).toHaveLength(3);
    expect(selectedIds[0]).toBe(backer);
    expect(selectedIds[2]).toBe(nodeAt(crew.launches[0]?.creator as string));
    fireEvent.click(mark);
    expect(screen.queryByRole("region", { name: /Transfers/ })).toBeNull();
  });

  it("lets the analyst overrule the service rule, both ways, and tells the host", () => {
    const onStateChange = vi.fn();
    setup({ onStateChange });
    fireEvent.click(button("Set aside: WAL-001"));
    expect(summary()).toHaveTextContent("No wallet that counts stands behind more than one of 12");
    expect(onStateChange).toHaveBeenLastCalledWith({
      ...defaultCampaignViewState,
      aside: { [backer]: true },
    });
    fireEvent.click(button("Count it: WAL-002"));
    expect(summary()).toHaveTextContent("WAL-002 stands behind 2 of 12 launches · 1 set aside");
    expect(onStateChange).toHaveBeenLastCalledWith({
      ...defaultCampaignViewState,
      aside: { [backer]: true, [service]: false },
    });
  });

  it("cuts the reach from three steps to the creators alone, and closes a mark out of reach", () => {
    setup();
    const far = marks().find((mark) => mark.textContent === "3") as HTMLElement;
    fireEvent.click(far);
    fireEvent.click(button("Up to 2 steps upstream"));
    expect(summary()).toHaveTextContent("WAL-001 stands behind 6 of 12 launches");
    expect(screen.queryByRole("region", { name: /Transfers/ })).toBeNull();
    expect(rows().map(linkOf)).toContain("nothing shared within 2 steps");
    fireEvent.click(button("Creators only"));
    expect(rows().map(linkOf)).toContain("creator of no other launch");
    expect(marks()).toHaveLength(0);
    expect(summary()).toHaveTextContent("No wallet that counts stands behind more than one");
  });

  it("takes its state from its host", () => {
    setup({ state: { ...defaultCampaignViewState, steps: 1 } });
    expect(button("Up to 1 step upstream")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(button("Up to 3 steps upstream"));
    expect(button("Up to 1 step upstream")).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps marks to one Tab stop, and the arrow keys move along a line and a launch", () => {
    setup({ state: { ...defaultCampaignViewState, aside: { [service]: false } } });
    const stops = () => marks().filter((mark) => mark.tabIndex === 0);
    expect(stops()).toEqual([marks()[0]]);
    act(() => marks()[0]?.focus());
    fireEvent.keyDown(marks()[0] as HTMLElement, { key: "ArrowDown" });
    // Down the backer's line: past the second launch, which the service paid for.
    expect(rows()[2]).toContainElement(document.activeElement as HTMLElement);
    expect(stops()).toEqual([document.activeElement]);
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "ArrowUp" });
    expect(document.activeElement).toBe(marks()[0]);
  });

  it("draws a dense case's nearest wallets and says how many it leaves out", () => {
    setup({ index: desk });
    expect(screen.getAllByTestId("campaign-wallet")).toHaveLength(32);
    // Several are level at the top, so none is named.
    expect(summary()).toHaveTextContent(/^\d+ wallets each stand behind 119 of 120 launches/);
    expect(summary()).toHaveTextContent(/showing 32 of 1,825 · too many to single one out/);
    const row = rows()[60] as HTMLElement;
    const [first, second] = [...row.querySelectorAll<HTMLElement>("[data-mark]")];
    act(() => first?.focus());
    fireEvent.keyDown(first as HTMLElement, { key: "ArrowRight" });
    expect(second).toHaveFocus();
    cleanup();
    setup({ index: desk, state: { ...defaultCampaignViewState, steps: 0 } });
    expect(summary()).toHaveTextContent(
      "WAL-016 stands behind 10 of 120 launches · 20 other wallets behind more than one",
    );
    expect(screen.getAllByTestId("campaign-wallet")).toHaveLength(21);
    expect(marks()[0]).toHaveAccessibleName(/0 steps: the creator of/);
  }, 30_000);

  it("draws a mark that rests on a transfer with no signature hollow, and says which it is", () => {
    const unsigned = buildIndex(unsignedTransfers(crew.files));
    setup({ index: unsigned });
    expect(summary()).toHaveTextContent(/transfers reported, no signature/);
    const mark = marks().find(
      (each) => each.dataset.reported === "true" && each.textContent === "2",
    );
    expect(mark).toHaveAccessibleName(/by a transfer with no signature$/);
    fireEvent.click(mark as HTMLElement);
    const reason = screen.getByRole("region", { name: "Transfers behind the mark" });
    expect(reason).toHaveTextContent("2 transfers reported, no signature");
    expect(within(reason).getAllByText(/, no signature, to/)).toHaveLength(2);
    cleanup();
    setup();
    expect(marks().every((each) => each.dataset.reported === "false")).toBe(true);
    expect(summary()).not.toHaveTextContent("no signature");
  });

  it("never says who owns a wallet", () => {
    setup();
    fireEvent.click(marks()[0] as HTMLElement);
    expect(document.body.textContent).not.toMatch(/owner|same person/i);
  });

  it("says when it is loading, empty or can't be read, and takes a class name", () => {
    const view = () => screen.getByTestId("campaign-view");
    const { rerender } = render(<CampaignView index={null} className="mine" />);
    expect(view()).toHaveClass("mine");
    expect(view()).toHaveAttribute("aria-busy", "true");
    const bare = buildIndex(crew.files.filter((file) => file.path === "00_CASE.md"));
    rerender(<CampaignView index={bare} />);
    expect(view()).toHaveTextContent("This case has no launch list yet.");
    rerender(<CampaignView index={index} error="row 12 is broken" />);
    expect(screen.getByRole("alert")).toHaveTextContent("row 12 is broken");
  });
});

// Two campaign panels on one store (a split, or a popout) agree, by the views' shared contract.
const panel = (name: string): ContractView => ({
  name,
  mount(store: SelectionStore, container: HTMLElement) {
    render(<CampaignView index={index} store={store} />, { container });
    // The contract's ids are given before the case is built, so it names the wallets by their place.
    const at = (id: string) =>
      container.querySelectorAll<HTMLElement>("thead [data-node-id]")[
        id === FIRST ? 0 : 1
      ] as HTMLElement;
    const nameOf = (id: string) => (id === backer ? FIRST : id === service ? SECOND : id);
    return {
      select: (id) => fireEvent.click(at(id)),
      hover: (id) => {
        if (id) fireEvent.pointerEnter(at(id));
        else fireEvent.pointerLeave(at(FIRST));
      },
      selected: () => readMarked(container, "aria-pressed").map(nameOf),
      hovered: () => readMarked(container, "data-hovered").map(nameOf)[0] ?? null,
    };
  },
});
const FIRST = "the backer";
const SECOND = "the service";
selectionContract(panel("the campaign"), panel("a second campaign"), [FIRST, SECOND]);
