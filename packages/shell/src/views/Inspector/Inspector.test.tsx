import "@testing-library/jest-dom/vitest";
import {
  buildIndex,
  createQueryApi,
  type FlowCase,
  importFlowCase,
  nodeId,
} from "@burn/case-model";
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

  it("opens the file where it is written, at the line, and selects nothing else", () => {
    const onOpenFile = vi.fn();
    const store = show([wallet], { onOpenFile });
    fireEvent.click(screen.getByRole("button", { name: "WAL-001.md, line 3" }));
    expect(onOpenFile).toHaveBeenLastCalledWith("wallets/WAL-001.md", 3);

    fireEvent.click(within(screen.getByTestId("backlinks-section")).getByTestId("list-row"));
    expect(onOpenFile).toHaveBeenLastCalledWith("notes/desk.md", 3);
    expect(selectedOf(store)).toEqual([wallet]);

    // An address is only named in a file; a record is its words in one.
    expect(screen.queryByRole("button", { name: "Open the file" })).toBeNull();
    act(() => store.getState().select(["observation:OBS-001"]));
    fireEvent.click(screen.getByRole("button", { name: "Open the file" }));
    expect(onOpenFile).toHaveBeenLastCalledWith("observations/OBS-001.md", expect.any(Number));
    expect(onOpenFile).toHaveBeenCalledTimes(3);
  });

  it("only says where it is written when nothing can open a file", () => {
    show([wallet]);
    expect(row("Written in")).toHaveTextContent("WAL-001.md, line 3");
    expect(within(row("Written in")).queryByRole("button")).toBeNull();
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

describe("Inspector on an EVM chain (ADR-046)", () => {
  const HASH = `0x${"ab".repeat(32)}`;
  const [FROM, TO] = [`0x${"11".repeat(20)}`, `0x${"22".repeat(20)}`];
  const evm = buildIndex([
    {
      path: "transfers/trace.csv",
      content: [
        "chain,tx_hash,from_address,to_address,asset,units,decimals,block_time",
        `base,${HASH},${FROM},${TO},USDC,1000000,6,2026-12-01T00:00:00Z`,
        "",
      ].join("\n"),
    },
    {
      path: "wallets/one.md",
      content: `---\ntype: wallet\nchain: base\naddress: "${FROM}"\nmap_part: Unlabelled source\nmap_stage: 0\n---\n# One\n`,
    },
    {
      path: "observations/OBS-01.md",
      content: `---\ntype: observation\nid: OBS-01\nreceipts: "[[${HASH}]]"\n---\n# The first transfer from One\n`,
    },
    {
      path: "statements/POST-01.md",
      content:
        "---\ntype: statement\nid: POST-01\nauthor: A tracker\ntimestamp: 2026-12-01T01:00:00Z\n---\n# It moved\n",
    },
  ]);
  const show = (id: string) => {
    const store = createSelectionStore();
    store.getState().select([id]);
    render(
      <TooltipProvider>
        <Inspector index={evm} store={store} />
      </TooltipProvider>,
    );
    return screen.getByTestId("inspector");
  };

  it("names a transaction by its hash and its chain", () => {
    const root = show(`tx:base:${HASH}`);
    expect(root).toHaveTextContent("Transaction on Base");
    expect(root).not.toHaveTextContent("Signature");
  });

  it("gives the part the case says a wallet plays, as the case's word", () => {
    expect(show(`wallet:base:${FROM}`)).toHaveTextContent("The case calls itUnlabelled source");
  });

  it("shows an observation's transaction as its receipt, not a gap", () => {
    const tx = [{ node: `tx:base:${HASH}`, id: HASH, type: "tx" }];
    expect(inspect(evm, "observation:OBS-01")?.receipts).toEqual(tx);
    const claims = inspect(evm, `tx:base:${HASH}`)?.claims;
    expect(claims?.map(({ receipts }) => receipts)).toEqual([tx]);
    expect(show(`tx:base:${HASH}`)).not.toHaveTextContent("No receipt");
  });

  it("lists the hash of every transfer a wallet made or got, and opens one", () => {
    expect(inspect(evm, `wallet:base:${TO}`)?.receipts.map(({ id }) => id)).toEqual([HASH]);
    const root = show(`wallet:base:${FROM}`);
    expect(root).not.toHaveTextContent("No receipts");
    const receipts = within(root).getByTestId("receipts-section");
    fireEvent.click(within(receipts).getByTestId("receipt-chip"));
    expect(root).toHaveAttribute("data-node", `tx:base:${HASH}`);
  });

  it("adds up the chain's own coin, and counts bait apart from the money", () => {
    const BAIT = `0x${"33".repeat(20)}`;
    const row = (at: number, from: string, to: string, asset: string, units: string, kind = "") =>
      `base,0x${String(at).padStart(64, "0")},${from},${to},${asset},${units},18,2026-12-0${at}T00:00:00Z,${kind}`;
    const index = buildIndex([
      {
        path: "transfers/trace.csv",
        content: [
          "chain,tx_hash,from_address,to_address,asset,units,decimals,block_time,kind",
          row(1, FROM, TO, "WETH", "5"),
          row(2, FROM, TO, "WETH", "5"),
          row(3, FROM, TO, "ETH", "2000000000000000000"),
          row(4, BAIT, TO, "ETH", "1", "dust"),
          "",
        ].join("\n"),
      },
    ]);
    const found = inspect(index, `wallet:base:${TO}`);
    expect(found?.money?.in).toMatchObject({
      transfers: 3,
      total: { units: 2_000_000_000_000_000_000n, decimals: 18, symbol: "ETH" },
      others: 1,
    });
    expect(found?.money?.in.parties.map(({ node }) => node)).toEqual([`wallet:base:${FROM}`]);
    expect(found?.money?.dust).toBe(1);
  });

  it("never shows a public statement as something observed", () => {
    const root = show("note:statements/POST-01.md");
    expect(root).toHaveTextContent("Public statement");
    expect(root).toHaveTextContent("not read from a chain");
    expect(root).toHaveTextContent("Said byA tracker");
    expect(root).not.toHaveTextContent("Observed");
  });
});

describe("Inspector on what the pattern rules find (ADR-050)", () => {
  // Synthetic: every wallet, hash, time and amount is made up. The recipient of B's deposits is the
  // mixer router the rules know.
  const [A, B, C] = ["a1", "b2", "c3"].map((byte) => `0x${byte.repeat(20)}`) as [
    string,
    string,
    string,
  ];
  const ROUTER = "0xd90e2f925da726b50c4ed8d0fb90ad053324f31b";
  const hash = (at: number) => `0x${String(at).padStart(64, "0")}`;
  const sent = (at: number, from: string, to: string, amount: string) => ({
    id: `E${at}`,
    chain: "ethereum" as const,
    timestamp_utc: new Date(Date.parse("2026-11-02T12:00:00Z") + at * 30_000).toISOString(),
    tx: hash(at),
    from,
    to,
    asset: "ETH",
    amount,
    amount_units: `${amount}${"0".repeat(18)}`,
  });
  const flow: FlowCase = {
    case: { id: "synthetic", title: "Synthetic" },
    nodes: [A, B, C, ROUTER].map((address) => ({
      address,
      role: "cluster",
      label: address === ROUTER ? "a contract" : `made up ${address.slice(2, 4)}`,
      chains: ["ethereum"],
    })),
    events: [
      ...[1, 2, 3, 4].map((at) => sent(at, A, C, "100")),
      ...["10", "10", "10", "1"].map((amount, turn) => sent(20 + turn, B, ROUTER, amount)),
      sent(40, C, A, "7"),
    ],
    timeline: [],
  };
  const index = buildIndex([
    ...importFlowCase(flow),
    {
      path: "notes/said.md",
      content: `# Said\n\n> [!claim derived 0.6] made up a1 pays in rounds. [[${hash(1)}]]\n> ^c-1\n`,
    },
  ]);
  const id = (address: string) => nodeId.wallet("ethereum", address);
  const tx = (at: number) => nodeId.tx("ethereum", hash(at));
  const written = "claim:notes/said.md#^c-1";
  const PATTERN = /@\d+$/;
  const patternsIn = (node: string) =>
    (inspect(index, node)?.claims ?? []).filter(({ name }) => PATTERN.test(name ?? ""));
  const show = (node: string) => {
    const store = createSelectionStore();
    store.getState().select([node]);
    render(
      <TooltipProvider>
        <Inspector index={index} store={store} />
      </TooltipProvider>,
    );
    return store;
  };

  it("lists a wallet's as derived, after what the case says, with no confidence of its own", () => {
    const claims = inspect(index, id(A))?.claims ?? [];
    expect(claims.map(({ id: claim }) => claim)[0]).toBe(written);
    expect(claims[0]).toMatchObject({ confidence: 0.6, node: written });
    expect(claims.slice(1)).toEqual([
      {
        id: expect.stringContaining("pattern:fixed-size-transfers@1:ethereum:"),
        node: tx(1),
        name: "fixed-size-transfers@1",
        text: expect.stringContaining("sent 4 transfers of 100 ETH to 0xc3c3…c3c3 on Ethereum"),
        tier: "derived",
        confidence: null,
        receipts: [1, 2, 3, 4].map((at) => ({ node: tx(at), id: hash(at), type: "tx" })),
      },
    ]);

    show(id(A));
    const [derived, ...others] = screen.getAllByTestId("claims-tier");
    expect(others).toEqual([]);
    expect(derived?.dataset.tier).toBe("derived");
    const row = within(derived as HTMLElement)
      .getAllByTestId("claim-row")
      .at(-1);
    expect(row).toHaveTextContent("fixed-size-transfers@14 receipts");
    expect(row).not.toHaveTextContent(/confidence|verified|missing/i);
  });

  it("goes to the first transaction it rests on, which lists it too", () => {
    const store = show(id(A));
    fireEvent.click(screen.getByRole("button", { name: /sent 4 transfers of 100 ETH/ }));
    expect(store.getState().selectedIds).toEqual([tx(1)]);
    expect(screen.getByTestId("inspector")).toHaveTextContent("sent 4 transfers of 100 ETH");

    act(() => store.getState().select([id(A)]));
    fireEvent.click(screen.getByRole("button", { name: /pays in rounds/ }));
    expect(store.getState().selectedIds).toEqual([written]);
  });

  it("is under each transaction it cites, and no other", () => {
    for (const at of [1, 2, 3, 4]) expect(patternsIn(tx(at))).toEqual(patternsIn(id(A)));
    expect(patternsIn(tx(40))).toEqual([]);
  });

  it("names a mixer's deposits as that, and says nothing of who only received them", () => {
    const texts = patternsIn(id(B)).map(({ name, text }) => `${name} ${text}`);
    expect(texts).toEqual([
      expect.stringMatching(/^fixed-size-transfers@1 .* made 3 deposits of 10 ETH to Tornado Cash/),
      expect.stringMatching(/^descending-denominations@1 .* the split wasn't checked\.$/),
      expect.stringMatching(/^deposit-cadence@1 .* The middle gap between them was 30 seconds/),
    ]);
    expect(patternsIn(id(ROUTER))).toEqual([]);
    expect(patternsIn(id(C))).toEqual([]);
    show(id(ROUTER));
    expect(screen.queryByTestId("claims-section")).toBeNull();
  });

  it("counts a transaction the case doesn't hold as missing, and opens at one it does", () => {
    // Every transfer the index holds has its transaction, so a finding that lost one is made here.
    const api = createQueryApi(index);
    const [finding] = api.patterns(id(A));
    if (!finding) throw new Error("no pattern to take a transaction from");
    const lost = { ...finding, txNodes: [tx(99), ...finding.txNodes] };
    const claim = inspect(index, id(A), { ...api, patterns: () => [lost] })?.claims.at(-1);
    expect(claim?.receipts).toHaveLength(5);
    expect(claim?.receipts.filter(({ missing }) => missing)).toEqual([
      { node: tx(99), id: hash(99), type: "tx", missing: true },
    ]);
    expect(claim?.node).toBe(tx(1));
  });

  it("leaves the wallet as the case describes it", () => {
    expect(inspect(index, id(A))?.node).toMatchObject({ part: "Cluster wallet", stage: 1 });
    expect(index.nodesByKind.get("wallet")?.size).toBe(4);
  });
});

describe("Inspector on lookalikes and crossings (ADR-051)", () => {
  // Synthetic: every address, hash, time and amount is made up.
  const V = `0x${"a1".repeat(20)}`;
  const REAL = `0xc0de${"3".repeat(32)}7f7f`;
  const COPY = `0xc0de${"5".repeat(32)}7f7f`;
  const VAULT = `0x${"ee".repeat(20)}`;
  const hash = (at: number) => `0x${String(at).padStart(64, "0")}`;
  type Event = FlowCase["events"][number];
  const sent = (at: number, from: string, to: string, amount: string, more?: Partial<Event>) => ({
    id: `E${at}`,
    chain: "ethereum" as const,
    timestamp_utc: new Date(Date.parse("2026-11-02T12:00:00Z") + at * 30_000).toISOString(),
    tx: hash(at),
    from,
    to,
    asset: "ETH",
    amount,
    amount_units: null,
    ...more,
  });
  const flow: FlowCase = {
    case: { id: "synthetic", title: "Synthetic" },
    nodes: [V, REAL, COPY, VAULT].map((address) => ({
      address,
      role: "counterparty",
      label: null,
      chains: ["ethereum", "base"],
    })),
    events: [
      sent(1, V, REAL, "40"),
      sent(2, COPY, V, "0.0001"),
      sent(3, V, VAULT, "50", { bridge: { service: "THORChain", side: "in", memo: `=:f:${V}` } }),
      sent(9, VAULT, V, "49.8", {
        chain: "base",
        bridge: { service: "THORChain", side: "out", memo: `OUT:${hash(3).slice(2)}` },
      }),
    ],
    timeline: [],
  };
  const index = buildIndex(importFlowCase(flow));
  const claims = (node: string, rule: string) =>
    (inspect(index, node)?.claims ?? []).filter(({ name }) => name === `${rule}@1`);

  it("tells the wallet what was set aside, and the lookalike which address it copies", () => {
    const [whole] = claims(nodeId.wallet("ethereum", V), "lookalike-transfers");
    expect(whole?.text).toMatch(/^1 transfer between .* is set aside, so no other rule counts it/);
    expect(whole).toMatchObject({ tier: "derived", confidence: null });
    const [own, ...others] = claims(nodeId.wallet("ethereum", COPY), "lookalike-transfers");
    expect(others).toEqual([]);
    expect(own?.text).toMatch(/^Set aside: 0xc0de5+7f7f matches the first 4 and last 4 characters/);
    expect(own?.receipts.map(({ id }) => id)).toEqual([hash(1), hash(2)]);
  });

  it("cites a crossing's transactions on the chain each is on, and is under both", () => {
    const into = nodeId.tx("ethereum", hash(3));
    const out = nodeId.tx("base", hash(9));
    for (const node of [into, out, nodeId.wallet("base", V)]) {
      const [claim, ...others] = claims(node, "bridge-crossing");
      expect(others).toEqual([]);
      expect(claim?.receipts).toEqual([
        { node: into, id: hash(3), type: "tx" },
        { node: out, id: hash(9), type: "tx" },
      ]);
    }
    expect(claims(into, "bridge-crossing")[0]?.text).toContain(`in ${hash(3)}, and 49.8 ETH`);
  });

  it("shows both in the Derived list, with their receipts and nothing said of how sure", () => {
    const store = createSelectionStore();
    store.getState().select([nodeId.wallet("ethereum", V)]);
    render(
      <TooltipProvider>
        <Inspector index={index} store={store} />
      </TooltipProvider>,
    );
    const [derived, ...others] = screen.getAllByTestId("claims-tier");
    expect(others).toEqual([]);
    expect(derived).toHaveTextContent("lookalike-transfers@1");
    expect(derived).toHaveTextContent("bridge-crossing@1");
    expect(derived).not.toHaveTextContent(/confidence|verified|missing/i);
    fireEvent.click(screen.getByRole("button", { name: /paid 50 ETH into THORChain/ }));
    expect(store.getState().selectedIds).toEqual([nodeId.tx("ethereum", hash(3))]);
  });
});
