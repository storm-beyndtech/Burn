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
const notes = () => screen.getByTestId("campaign-notes");
const wallets = () => screen.getAllByTestId("campaign-wallet");
const nothing = () => screen.getByTestId("campaign-nothing");
const launches = () => screen.getAllByTestId("campaign-launch");
const reason = () => screen.getByRole("region", { name: "Transfers behind the launch" });
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const rowOf = (label: string) =>
  wallets().find((row) => row.querySelector("[data-row]")?.textContent === label) as HTMLElement;
/** A row's marks: each its place among the launches, and half its height. */
const marksOf = (row: HTMLElement) =>
  [...(row.querySelectorAll("path")[1]?.getAttribute("d") ?? "").matchAll(/M([\d.]+) (\d+)/g)].map(
    ([, x, top]) => ({ at: Number(x) - 0.5, half: 12 - Number(top) }),
  );

describe("CampaignView", () => {
  it("says one wallet stands behind 8 of 12 launches, and sets the service aside with its count", () => {
    setup();
    expect(summary()).toHaveTextContent("WAL-001 stands behind 8 of 12 launches");
    const [first, second, ...others] = wallets();
    expect(others).toHaveLength(0);
    expect(first).toHaveAttribute("data-aside", "false");
    expect(first).toHaveTextContent(/WAL-001.*8.*2 to 3 steps up/);
    expect(second).toHaveAttribute("data-aside", "true");
    expect(second).toHaveTextContent(/WAL-002.*2.*likely a service, pays 42/);
  });

  it("marks each launch at its place in time, taller the nearer the wallet is", () => {
    setup();
    const truth = (backing: string) =>
      [...crew.launches]
        .sort((a, b) => a.time - b.time)
        .flatMap((launch, at) =>
          launch.backing === backing ? [{ at, half: [9, 7, 5, 3][launch.steps as number] }] : [],
        );
    expect(marksOf(rowOf("WAL-001"))).toEqual(truth("crew"));
    expect(marksOf(rowOf("WAL-002"))).toEqual(truth("service"));
  });

  it("opens the launch whose mark is nearest the pointer", () => {
    const store = setup();
    const strip = within(rowOf("WAL-001")).getByTestId("campaign-strip");
    vi.spyOn(strip, "getBoundingClientRect").mockReturnValue({ left: 0, width: 120 } as DOMRect);
    const last = marksOf(rowOf("WAL-001")).at(-1)?.at as number;
    fireEvent.click(strip, { clientX: last * 10 + 5 });
    expect(launches().at(-1)).toHaveAttribute("aria-current", "true");
    fireEvent.pointerMove(strip, { clientX: 0 });
    expect(launches()[0]).toHaveAttribute("data-hovered", "true");
    fireEvent.pointerLeave(strip);
    expect(store.getState().hoveredId).toBeNull();
  });

  it("tells apart what the case can't show from what isn't shared", () => {
    setup();
    expect(nothing()).toHaveTextContent("1 with no funding on record · 1 paid only after launch");
    fireEvent.click(button("Nothing shared"));
    expect(nothing()).toHaveAttribute("data-open", "true");
    expect(launches()).toHaveLength(2);
    expect(reason()).toHaveTextContent(/: a launch with no funding on record/);
    fireEvent.click(launches()[1] as HTMLElement);
    expect(reason()).toHaveTextContent(/: a launch paid only after launch/);
    expect(screen.queryByTestId("campaign-transfer")).toBeNull();
  });

  it("says when a launch has no time, no dated funding, or shares nothing", () => {
    // Any 43 base58 letters from A up are a valid address.
    const wallet = (n: number) => ("ABCDEFGHJ"[n - 1] as string).repeat(43);
    const token = (n: number) => `${wallet(n).slice(1)}z`;
    const list = [
      { mint: token(2), creator: wallet(2) },
      { mint: token(3), creator: wallet(3), created: "2026-06-02T00:00:00Z" },
      { mint: token(4), creator: wallet(4), created: "2026-06-03T00:00:00Z" },
    ];
    const row = (n: number, to: number, time: string) =>
      `${String(n).repeat(87)},${n},${time},${wallet(9)},${wallet(to)},transfer,5000000,${wallet(9)}`;
    setup({
      index: buildIndex([
        { path: "data/derived/launches.json", content: JSON.stringify(list) },
        {
          path: "data/derived/transfers.csv",
          content: `signature,slot,block_time,source,target,kind,lamports,fee_payer\n${row(5, 3, "")}\n${row(6, 4, "2026-06-01T00:00:00Z")}\n`,
        },
      ]),
    });
    expect(summary()).toHaveTextContent("No wallet that counts stands behind more than one of 3");
    for (const words of [
      "1 with undated funding",
      "1 whose funding leads to no other launch",
      "1 with no launch time",
    ])
      expect(nothing()).toHaveTextContent(words);
    // With no wallet to open, the launches that share nothing are: the pane is never empty.
    expect(nothing()).toHaveAttribute("data-open", "true");
    expect(launches()[2]).toHaveTextContent("undated");
    fireEvent.click(launches()[2] as HTMLElement);
    expect(reason()).toHaveTextContent("no time in the case");
    expect(document.body).not.toHaveTextContent("1970");
  });

  it("shows the day alone when that is all the case gives, and says when nothing is dated", () => {
    const [creator, funder] = ["B", "C"].map((letter) => letter.repeat(43)) as [string, string];
    const mints = ["D", "E"].map((letter) => letter.repeat(43));
    const files = (created?: string) => [
      {
        path: "launches.json",
        content: JSON.stringify(mints.map((mint) => ({ mint, creator, created }))),
      },
      {
        path: "transfers.csv",
        content: `date_time,source,target,sol\n2026-06-01,${funder},${creator},1`,
      },
    ];
    setup({ index: buildIndex(files("2026-06-02")) });
    expect(
      wallets().map((row) => row.lastElementChild?.previousElementSibling?.textContent),
    ).toEqual(["launched them itself", "1 step up"]);
    fireEvent.click((wallets()[1] as HTMLElement).querySelector("[data-row]") as HTMLElement);
    expect(launches()[0]).toHaveTextContent(/2026-06-02(?! \d)/);
    expect(reason()).toHaveTextContent("2026-06-01, no time given");
    expect(reason()).toHaveTextContent("2026-06-02, no time given");
    expect(reason()).not.toHaveTextContent("UTC");
    cleanup();
    setup({ index: buildIndex(files()) });
    expect(screen.getByText("Each launch, none of them dated")).toBeInTheDocument();
  });

  it("opens the first wallet by itself, and a launch's transfers in order", () => {
    const store = setup();
    expect(rowOf("WAL-001")).toHaveAttribute("data-open", "true");
    expect(launches()).toHaveLength(8);
    // Nothing was picked, so no other view changes.
    expect(store.getState().selectedIds).toEqual([]);
    fireEvent.click(launches()[0] as HTMLElement);
    const steps = within(reason()).getAllByTestId("campaign-transfer");
    expect(steps).toHaveLength(2);
    const times = steps.map((step) => step.textContent?.match(/\d{4}-.+ UTC/)?.[0] as string);
    expect([...times].sort()).toEqual(times);
    expect(reason()).toHaveTextContent(/derived from 2 transfers, smallest [\d.]+ SOL/);
    // The wallets on the path are selected in every view.
    const { selectedIds } = store.getState();
    expect(selectedIds).toHaveLength(3);
    expect(selectedIds[0]).toBe(backer);
    expect(selectedIds[2]).toBe(nodeAt(crew.launches[0]?.creator as string));
    fireEvent.click(button("WAL-002"));
    expect(store.getState().selectedIds).toEqual([service]);
    expect(launches()).toHaveLength(2);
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
    expect(summary()).toHaveTextContent("WAL-002 stands behind 2 of 12 launches");
    expect(onStateChange).toHaveBeenLastCalledWith({
      ...defaultCampaignViewState,
      aside: { [backer]: true, [service]: false },
    });
  });

  it("cuts the reach from three steps to the creators alone, and closes a launch out of reach", () => {
    setup();
    const far = marksOf(rowOf("WAL-001")).findIndex(({ half }) => half === 3);
    fireEvent.click(launches()[far] as HTMLElement);
    expect(reason()).toHaveTextContent("WAL-001 is 3 steps behind");
    fireEvent.click(button("Up to 2 steps upstream"));
    expect(summary()).toHaveTextContent("WAL-001 stands behind 6 of 12 launches");
    expect(reason()).toHaveTextContent("WAL-001 is 2 steps behind");
    expect(nothing()).toHaveTextContent("with nothing shared within 2 steps");
    fireEvent.click(button("Creators only"));
    expect(nothing()).toHaveTextContent("12 whose creator has no other launch");
    expect(screen.queryAllByTestId("campaign-wallet")).toHaveLength(0);
    expect(summary()).toHaveTextContent("No wallet that counts stands behind more than one");
  });

  it("takes its state from its host", () => {
    setup({ state: { ...defaultCampaignViewState, steps: 1 } });
    expect(button("Up to 1 step upstream")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(button("Up to 3 steps upstream"));
    expect(button("Up to 1 step upstream")).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps each list to one Tab stop, and Up and Down move between its rows", () => {
    setup();
    for (const list of ["table", "list"]) {
      const rows = () => [
        ...(screen.getAllByRole(list)[0] as HTMLElement).querySelectorAll<HTMLElement>(
          "[data-row]",
        ),
      ];
      expect(rows().filter((row) => row.tabIndex === 0)).toEqual([rows()[0]]);
      act(() => rows()[0]?.focus());
      fireEvent.keyDown(rows()[0] as HTMLElement, { key: "ArrowDown" });
      expect(rows()[1]).toHaveFocus();
      fireEvent.keyDown(rows()[1] as HTMLElement, { key: "ArrowUp" });
      expect(rows()[0]).toHaveFocus();
    }
  });

  it("draws a dense case's nearest wallets, says how many it leaves out, and lists 50 launches", () => {
    setup({ index: desk });
    // The nearest first, and the rest when they are asked for.
    expect(wallets()).toHaveLength(8);
    fireEvent.click(button("Show 24 more"));
    expect(wallets()).toHaveLength(32);
    // Several are level at the top, so none is named.
    expect(summary()).toHaveTextContent(/\d+ wallets each stand behind 119 of 120 launches/);
    expect(notes()).toHaveTextContent("1,793 other wallets left out: too many to single one out");
    expect(launches()).toHaveLength(50);
    fireEvent.click(button("69 more"));
    expect(launches()).toHaveLength(119);
    cleanup();
    setup({ index: desk, state: { ...defaultCampaignViewState, steps: 0 } });
    expect(summary()).toHaveTextContent("WAL-016 stands behind 10 of 120 launches");
    expect(wallets()).toHaveLength(6);
    fireEvent.click(button("Show 15 more"));
    expect(wallets()).toHaveLength(21);
    expect(screen.queryByTestId("campaign-notes")).toBeNull();
    expect(wallets()[0]).toHaveTextContent("launched them itself");
    expect(reason()).toHaveTextContent(/^WAL-016 is the creator of/);
  }, 30_000);

  it("breaks a mark that rests on a transfer with no signature, and says which it is", () => {
    setup();
    const whole = marksOf(rowOf("WAL-001")).length;
    expect(screen.queryByTestId("campaign-notes")).toBeNull();
    cleanup();
    setup({ index: buildIndex(unsignedTransfers(crew.files)) });
    expect(notes()).toHaveTextContent(/transfers reported, no signature/);
    // Each is drawn as its two ends.
    expect(marksOf(rowOf("WAL-001"))).toHaveLength(whole * 2);
    expect(reason()).toHaveTextContent("2 transfers reported, no signature");
    expect(within(reason()).getAllByText(/UTC, no signature/)).toHaveLength(2);
  });

  it("gives the lower half what it is dragged to, within limits, and all of it back", () => {
    const onStateChange = vi.fn();
    setup({ onStateChange });
    const view = screen.getByTestId("campaign-view");
    const divider = screen.getByRole("separator", { name: "Resize" });
    const share = () => view.style.getPropertyValue("--share");
    vi.spyOn(view, "getBoundingClientRect").mockReturnValue({
      bottom: 900,
      height: 800,
    } as DOMRect);
    let held = false;
    Object.assign(divider, {
      setPointerCapture: () => {
        held = true;
      },
      hasPointerCapture: () => held,
    });
    expect(share()).toBe("");
    // Passing over it moves nothing.
    fireEvent.pointerMove(divider, { clientY: 300 });
    expect(share()).toBe("");
    fireEvent.pointerDown(divider);
    fireEvent.pointerMove(divider, { clientY: 300 });
    expect(share()).toBe("75%");
    expect(onStateChange).toHaveBeenLastCalledWith({ ...defaultCampaignViewState, split: 0.75 });
    fireEvent.pointerMove(divider, { clientY: 0 });
    expect(share()).toBe("85%");
    fireEvent.keyDown(divider, { key: "ArrowDown" });
    expect(Number.parseFloat(share())).toBeCloseTo(80);
    fireEvent.doubleClick(divider);
    expect(share()).toBe("");
  });

  it("never says who owns a wallet", () => {
    setup();
    fireEvent.click(launches()[0] as HTMLElement);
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
      container.querySelectorAll<HTMLElement>("table [data-node-id]")[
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
