import "@testing-library/jest-dom/vitest";
import { buildIndex } from "@burn/case-model";
import { TooltipProvider } from "@burn/ui";
import { createSelectionStore } from "@burn/viz";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createPortal } from "react-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Inspector, type InspectorProps } from "./Inspector";
import { inspect } from "./inspect";

// jsdom has no WebGL, and sigma reads WebGL's constants as viz loads. Nothing is drawn here.
vi.hoisted(() => {
  const constants = new Proxy({}, { get: () => 0 });
  const scope = globalThis as Record<string, unknown>;
  scope.WebGLRenderingContext ??= constants;
  scope.WebGL2RenderingContext ??= constants;
});
beforeAll(() => {
  // jsdom has no ResizeObserver; Radix ScrollArea measures with it.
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

const A = "GeUnfVQFsKLTJ7wbVGXhTnpTNd6RAsPzzPhy3qzca1F3";
const B = "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU";
const SIGNATURE =
  "5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW";
const LOST = SIGNATURE.replace("5VERv8", "4VERv8");
const index = buildIndex([
  {
    path: "transfers/one.csv",
    content: [
      "signature,block_time,from_address,to_address,lamports",
      `${SIGNATURE},2026-06-01T00:00:00Z,${A},${B},5000`,
      `,2026-06-02T00:00:00Z,${B},${A},7000`,
      "",
    ].join("\n"),
  },
  { path: "wallets/WAL-001.md", content: `---\nid: WAL-001\naddress: ${A}\n---\n# WAL-001\n` },
  { path: "notes/plain.md", content: "# Plain\n\nNothing about it.\n" },
  { path: "notes/desk.md", content: "# Desk\n\nSee [[WAL-001]].\n\nThen [[WAL-001]].\n" },
  {
    path: "observations/OBS-001.md",
    content: `---
type: observation
id: OBS-001
status: draft
confidence: high
---
# First funder

[[WAL-001]] pays first.

> [!claim observed 0.9] WAL-001 pays the first buyer. [[${SIGNATURE}]]
> ^c-1

> [!claim derived 0.6] The buyer is staged. [[${LOST}]]
> ^c-2
`,
  },
  {
    path: "hypotheses/HYP-001.md",
    content: `---
type: hypothesis
id: HYP-001
status: open
confidence: 0.4
supports:
  - "[[OBS-001]]"
---
# One hand

[[WAL-001]] is the desk.
`,
  },
]);
const wallet = `wallet:solana:${A}`;
const tx = `tx:solana:${SIGNATURE}`;

function show(selected: readonly string[], props: Partial<InspectorProps> = {}) {
  const store = createSelectionStore();
  store.getState().select(selected);
  render(
    <TooltipProvider>
      <Inspector index={index} store={store} {...props} />
    </TooltipProvider>,
  );
  return store;
}
const selectedOf = (store: ReturnType<typeof createSelectionStore>) => store.getState().selectedIds;
const row = (label: string) => screen.getByText(label).closest("div") as HTMLElement;
const figures = () => screen.queryAllByTestId("flow-figure").map((each) => each.textContent);

describe("Inspector", () => {
  it("says what the selection is, and follows it", () => {
    const store = show([wallet]);
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("WAL-001");
    expect(figures()).toEqual(["Sent0.000005 SOL1 transfer"]);

    act(() => store.getState().select([tx]));
    expect(screen.getByTestId("inspector")).toHaveAttribute("data-node", tx);
    expect(screen.getByText("Transaction")).toBeInTheDocument();
    expect(figures()).toEqual(["Moved0.000005 SOL1 transfer"]);
  });

  it("keeps a transfer with no signature out of the money, and says so", () => {
    show([wallet]);

    expect(screen.queryByText("Received")).toBeNull();
    expect(row("Not counted")).toHaveTextContent("1 transfer with no signature");
  });

  it("gives a day as a day, and never a time the case doesn't state", () => {
    const dated = buildIndex([
      {
        path: "transfers/days.csv",
        content: `signature,block_time,from_address,to_address,lamports\n,2026-06-04,${A},${B},5000\n`,
      },
    ]);
    show([wallet], { index: dated });

    expect(row("Seen")).toHaveTextContent("2026-06-04, no time given");
    expect(screen.queryByText(/\d\d:\d\d/)).toBeNull();
  });

  it("shows what is said about a wallet, each tier on its own", () => {
    show([wallet]);
    const tiers = screen.getAllByTestId("claims-tier");

    expect(tiers.map((tier) => tier.dataset.tier)).toEqual(["observed", "hypothesis"]);
    expect(tiers[0]).toHaveTextContent("First funder");
    expect(tiers[0]).toHaveTextContent("WAL-001 pays the first buyer.");
    expect(tiers[0]).toHaveTextContent("high confidence");
    expect(tiers[1]).toHaveTextContent("One hand");
  });

  it("counts a receipt the case doesn't hold as missing", () => {
    show(["observation:OBS-001"]);

    expect(
      within(screen.getByTestId("receipts-section")).getByText("1 is cited but isn't in the case"),
    ).toBeInTheDocument();
  });

  it("selects the claim, the receipt or the note that is pressed", () => {
    const store = show([wallet]);
    fireEvent.click(screen.getByRole("button", { name: /One hand/ }));
    expect(selectedOf(store)).toEqual(["hypothesis:HYP-001"]);

    act(() => store.getState().select([wallet]));
    const links = within(screen.getByTestId("backlinks-section"));
    // A note that links here twice is one note, and one already told as a claim isn't here.
    const [note, ...more] = links.getAllByTestId("list-row");
    expect(more).toEqual([]);
    expect(note).toHaveTextContent("line 3 +1");
    expect(note).toHaveAttribute("title", "Links to it, line 3, and 1 more");
    fireEvent.click(note as HTMLElement);
    expect(selectedOf(store)).toEqual(["note:notes/desk.md"]);

    act(() => store.getState().select(["observation:OBS-001"]));
    const receipts = within(screen.getByTestId("receipts-section"));
    fireEvent.click(receipts.getAllByTestId("receipt-chip").at(-1) as HTMLElement);
    expect(selectedOf(store)).toEqual([`unresolved:${LOST}`]);
  });

  it("shows the one picked last of many", () => {
    show([tx, wallet]);

    expect(screen.getByText("Wallet, last of 2")).toBeInTheDocument();
  });

  it("isn't there when nothing is selected, or the case doesn't hold it", () => {
    const store = show([]);
    expect(screen.queryByTestId("inspector")).toBeNull();

    act(() => store.getState().select(["wallet:solana:none"]));
    expect(screen.queryByTestId("inspector")).toBeNull();
  });

  it("clears the selection from its button or Escape", () => {
    const store = show([wallet]);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(selectedOf(store)).toEqual([]);
    expect(screen.queryByTestId("inspector")).toBeNull();

    act(() => store.getState().select([wallet]));
    fireEvent.keyDown(screen.getByTestId("inspector"), { key: "Escape" });
    expect(selectedOf(store)).toEqual([]);
  });

  it("lights who the money went to, and goes there", () => {
    const store = show([wallet]);
    const party = screen.getByTestId("flow-party");
    fireEvent.pointerEnter(party);
    expect(store.getState().hoveredId).toBe(`wallet:solana:${B}`);

    fireEvent.click(party);
    expect(selectedOf(store)).toEqual([`wallet:solana:${B}`]);
    expect(store.getState().hoveredId).toBeNull();
    expect(figures()).toEqual(["Received0.000005 SOL1 transfer"]);
  });

  it("holds the place while the case loads, and says why it couldn't be read", () => {
    show([wallet], { index: null });
    expect(screen.getAllByTestId("loading-state").length).toBeGreaterThan(0);
    cleanup();

    show([wallet], { index: null, error: "EACCES" });
    expect(screen.getByRole("alert")).toHaveTextContent("EACCES");
    expect(screen.queryByTestId("loading-state")).toBeNull();
  });

  it("has an outline only when a note is open", () => {
    const onJump = vi.fn();
    show([wallet]);
    expect(screen.queryByTestId("outline-section")).toBeNull();
    cleanup();

    const heading = { depth: 1, text: "Funding", id: "funding" };
    show([wallet], { headings: [heading], onJump });
    fireEvent.click(screen.getByRole("button", { name: "Funding" }));
    expect(onJump).toHaveBeenCalledExactlyOnceWith(heading);
  });

  it("works in another window's document, on the same selection", () => {
    const other = document.body.appendChild(document.createElement("iframe"))
      .contentDocument as Document;
    const store = createSelectionStore();
    render(
      <TooltipProvider>
        {createPortal(<Inspector index={index} store={store} />, other.body)}
      </TooltipProvider>,
    );
    act(() => store.getState().select([wallet]));
    expect(other.querySelector("h2")?.textContent).toBe("WAL-001");
    const claim = [...other.querySelectorAll("button")].find((each) =>
      each.textContent?.includes("One hand"),
    );
    fireEvent.click(claim as HTMLElement);

    expect(selectedOf(store)).toEqual(["hypothesis:HYP-001"]);
    expect(other.querySelector("h2")?.textContent).toBe("One hand");
  });
});

describe("what the Inspector reads", () => {
  it("rests a hypothesis on its evidence, and a claim on what it cites", () => {
    expect(inspect(index, "hypothesis:HYP-001")?.receipts.map(({ node }) => node)).toEqual([
      "observation:OBS-001",
    ]);
    expect(
      inspect(index, "claim:observations/OBS-001.md#^c-1")?.receipts.map(({ node }) => node),
    ).toEqual([tx]);
  });

  it("knows a transaction by its time, its money and its fee payer", () => {
    const found = inspect(index, tx);

    expect(found?.feePayer).toBeNull();
    expect(found?.money?.in).toMatchObject({
      transfers: 1,
      total: { units: 5000n, symbol: "SOL" },
      parties: [{ node: wallet, name: "WAL-001", transfers: 1 }],
    });
    const time = Date.parse("2026-06-01T00:00:00Z");
    expect(found?.seen).toEqual({ first: { time }, last: { time } });
  });

  it("shortens a missing signature like any other, and copies it whole", () => {
    show([`unresolved:${LOST}`]);

    const writeText = vi.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    const head = within(screen.getByTestId("subject-header"));
    expect(head.getByTestId("middle-truncate")).toHaveAttribute("data-shortened");
    expect(head.getByText("The case names it, but doesn't hold it.")).toBeInTheDocument();
    fireEvent.click(head.getByRole("button", { name: "Copy" }));
    expect(writeText).toHaveBeenCalledExactlyOnceWith(LOST);
  });

  it("says which claim names something missing, once", () => {
    const found = inspect(index, `unresolved:${LOST}`);

    expect(found?.links).toEqual([]);
    expect(found?.claims.map(({ id }) => id)).toContain("claim:observations/OBS-001.md#^c-2");
  });

  it("finds nothing said about what no note names", () => {
    expect(inspect(index, `wallet:solana:${B}`)?.claims).toEqual([]);
    expect(inspect(index, "note:notes/plain.md")?.links).toEqual([]);
  });
});
