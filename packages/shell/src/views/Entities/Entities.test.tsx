import "@testing-library/jest-dom/vitest";
import { buildIndex, type CaseFile } from "@burn/case-model";
import { createSelectionStore } from "@burn/viz";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createViewStateStore } from "../../layout/view-state";
import { Entities, type EntitiesProps } from "./Entities";
import { entitiesIn, having } from "./list";

// jsdom has no WebGL, and sigma, which viz brings, reads its constants as it loads.
vi.hoisted(() => {
  const constants = new Proxy({}, { get: () => 0 });
  const scope = globalThis as Record<string, unknown>;
  scope.WebGLRenderingContext ??= constants;
  scope.WebGL2RenderingContext ??= constants;
});
beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(cleanup);

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
/** A made-up key like `like`, another for each number. */
const key = (at: number, like: string) =>
  like.slice(0, 2) +
  [at % 24, Math.floor(at / 24) % 24, Math.floor(at / 576) % 24]
    .map((one) => LETTERS[one])
    .join("") +
  like.slice(5);
const wallet = (at: number) => key(at, "GeUnfVQFsKLTJ7wbVGXhTnpTNd6RAsPzzPhy3qzca1F3");
const signature = (at: number) =>
  key(
    at,
    "5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW",
  );
const HUB = wallet(0);
const transfers = (payers: number): CaseFile => ({
  path: "data/derived/transfers.csv",
  content: `signature,block_time,from_address,to_address,lamports\n${Array.from(
    { length: payers },
    (_, at) =>
      `${signature(at)},2026-06-0${(at % 9) + 1}T10:00:00Z,${wallet(at + 1)},${HUB},1000000000`,
  ).join("\n")}\n`,
});
const note = (path: string, content: string): CaseFile => ({ path, content });
const hub = note(
  "wallets/WAL-001.md",
  `---\nid: WAL-001\ntype: wallet\nchain: solana\naddress: ${HUB}\n---\n# Hub H\n`,
);
const log = note(
  "00_CASE.md",
  "# The case\n\nSee [[WAL-001]] and [[OBS-404]].\n\n[[OBS-404]] again.\n",
);
const index = buildIndex([transfers(12), hub, log]);

const setup = (props: Partial<EntitiesProps> = {}) => {
  const store = createSelectionStore();
  const onOpenFile = vi.fn();
  const memory = createViewStateStore();
  const all = { index, stateKey: "entities", onOpenFile, store, memory, ...props };
  const view = render(<Entities {...all} />);
  return {
    store,
    onOpenFile,
    memory,
    again: (next: Partial<EntitiesProps>) => view.rerender(<Entities {...all} {...next} />),
  };
};
const field = () => screen.getByRole("textbox", { name: "Name, address or job" });
const kind = (name: RegExp) => screen.getByRole("button", { name });
const rows = () => screen.getAllByRole("option");

describe("what the case has", () => {
  it("lists what has a name first, and says a wallet's job", () => {
    const { wallet: wallets, tx, missing } = entitiesIn(index);
    expect(wallets).toHaveLength(13);
    expect(wallets[0]).toMatchObject({ name: "WAL-001", address: HUB, job: { kind: "collects" } });
    expect(wallets[1]).not.toHaveProperty("name");
    // The newest first.
    const times = tx.map(({ when }) => when?.time ?? 0);
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(missing).toMatchObject([
      {
        name: "OBS-404",
        places: [
          { file: "00_CASE.md", line: 3 },
          { file: "00_CASE.md", line: 5 },
        ],
      },
    ]);
  });

  it("gives no time to a transaction the case doesn't date", () => {
    const undated = transfers(1);
    const content = undated.content.replace(/2026-06-01T10:00:00Z/, "");
    for (const each of entitiesIn(buildIndex([{ ...undated, content }])).tx)
      expect(each).not.toHaveProperty("when");
  });

  it("is found by every word asked for: name, address or job", () => {
    const { wallet: wallets } = entitiesIn(index);
    expect(having(wallets, "wal-001 collects")).toHaveLength(1);
    expect(having(wallets, HUB.slice(0, 12))).toHaveLength(1);
    expect(having(wallets, "wal-001 money")).toHaveLength(0);
  });

  it("lists thousands in well under a blink", () => {
    const large = buildIndex([transfers(5000)]);
    const start = performance.now();
    const { wallet: wallets } = entitiesIn(large);
    having(wallets, "money in");
    expect(performance.now() - start).toBeLessThan(500);
    expect(wallets).toHaveLength(5001);
  });
});

describe("Entities", () => {
  it("picks for every view, and shows what another view picked", () => {
    const { store } = setup();
    fireEvent.click(rows()[0] as HTMLElement);
    expect(store.getState().selectedIds).toEqual([`wallet:solana:${HUB}`]);
    expect(rows()[0]).toHaveAttribute("aria-selected", "true");
    const other = entitiesIn(index).wallet[2]?.id ?? "";
    act(() => store.getState().select([other]));
    expect(rows()[0]).toHaveAttribute("aria-selected", "false");
    expect(rows()[2]).toHaveAttribute("aria-selected", "true");
  });

  it("shows only the kinds the case has, each with how many", () => {
    setup();
    expect(kind(/^Wallets\s*13$/)).toHaveAttribute("aria-expanded", "true");
    expect(kind(/^Transactions\s*12$/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Programs/ })).toBeNull();
    fireEvent.click(kind(/^Transactions/));
    expect(screen.getByRole("listbox", { name: "Transactions" })).toBeInTheDocument();
    // One is open at a time, and the open one closes.
    expect(kind(/^Wallets/)).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(kind(/^Transactions/));
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("goes to the kind that has the words, and back to the one chosen", async () => {
    setup();
    fireEvent.change(field(), { target: { value: "obs-404" } });
    await waitFor(() => expect(kind(/^Missing\s*1$/)).toHaveAttribute("aria-expanded", "true"));
    fireEvent.change(field(), { target: { value: "" } });
    await waitFor(() => expect(kind(/^Wallets/)).toHaveAttribute("aria-expanded", "true"));
    fireEvent.change(field(), { target: { value: "zzzz" } });
    await screen.findByText("Nothing in the case is called “zzzz”.");
  });

  it("goes by keys from the field through the list and back", () => {
    const { store } = setup();
    field().focus();
    fireEvent.keyDown(field(), { key: "ArrowDown" });
    const list = screen.getByRole("listbox");
    expect(list).toHaveFocus();
    fireEvent.keyDown(list, { key: "ArrowDown" });
    fireEvent.keyDown(list, { key: "Enter" });
    expect(store.getState().selectedIds).toEqual([entitiesIn(index).wallet[1]?.id]);
    fireEvent.keyDown(list, { key: "Home" });
    fireEvent.keyDown(list, { key: "ArrowUp" });
    expect(field()).toHaveFocus();
  });

  it("draws only the rows in view", () => {
    setup({ index: buildIndex([transfers(3000)]) });
    expect(rows().length).toBeLessThan(80);
    expect(rows()[0]).toHaveAttribute("aria-setsize", "3001");
  });

  it("opens a missing name where it is written, and drops it once the case has it", () => {
    const { onOpenFile, again } = setup();
    fireEvent.click(kind(/^Missing/));
    const list = screen.getByRole("list", { name: "Missing" });
    fireEvent.click(within(list).getByRole("button", { name: /00_CASE\.md.*5/ }));
    expect(onOpenFile).toHaveBeenCalledWith("00_CASE.md", 5);
    again({
      index: buildIndex([
        transfers(12),
        hub,
        log,
        note("observations/OBS-404.md", "---\nid: OBS-404\n---\n# Found\n"),
      ]),
    });
    expect(screen.queryByRole("button", { name: /^Missing/ })).toBeNull();
    expect(kind(/^Wallets/)).toHaveAttribute("aria-expanded", "true");
  });

  it("keeps what was typed and the kind while it is away", () => {
    const { memory } = setup();
    fireEvent.click(kind(/^Transactions/));
    cleanup();
    setup({ memory });
    expect(kind(/^Transactions/)).toHaveAttribute("aria-expanded", "true");
  });

  it("says that it loads, why it can't, and that there is nothing", () => {
    setup({ index: null });
    expect(screen.queryByTestId("entities")).toBeNull();
    cleanup();
    setup({ error: "The folder isn't there." });
    expect(screen.getByText("The folder isn't there.")).toBeInTheDocument();
    cleanup();
    setup({ index: buildIndex([note("a.md", "# A\n")]) });
    expect(
      screen.getByText("No wallets, tokens or transactions in this case."),
    ).toBeInTheDocument();
  });
});
