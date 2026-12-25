// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { buildIndex, type Receipt } from "@burn/case-model";
import { TooltipProvider } from "@burn/ui";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { entitiesOf, isReceiptFile, ReceiptTab, ReceiptViewer } from "./ReceiptViewer";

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
const hex = (digit: string) => `sha256:${digit.repeat(64)}`;
const receipt: Receipt = {
  version: 1,
  chain: "solana",
  network: "mainnet-beta",
  method: "getTransaction",
  params: [SIGNATURE, { commitment: "finalized" }],
  finality: "finalized",
  anchor: { number: "483134776", hash: null },
  fetchedAt: "2026-06-01T00:03:00Z",
  rules: "burn-canonical/1",
  requestKey: hex("1"),
  digest: hex("2"),
  rawDigest: hex("3"),
};
const index = buildIndex([
  {
    path: "transfers/one.csv",
    content: `signature,block_time,from_address,to_address,lamports\n${SIGNATURE},2026-06-01T00:00:00Z,${A},${B},5000\n`,
  },
]);
const none = () => {};
const show = (element: ReactElement) => render(<TooltipProvider>{element}</TooltipProvider>);
const shown = (props: Partial<Parameters<typeof ReceiptViewer>[0]> = {}) =>
  show(<ReceiptViewer receipt={receipt} onOpenEntity={none} onOpenFile={none} {...props} />);

describe("ReceiptViewer", () => {
  it("says what was asked, when, and where the chain stood", () => {
    shown();
    const viewer = screen.getByTestId("receipt-viewer");

    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("getTransaction");
    for (const words of ["solana · mainnet-beta", "483134776", "finalized", receipt.digest])
      expect(viewer).toHaveTextContent(words);
    expect(viewer).toHaveTextContent(SIGNATURE);
  });

  it("never says it is verified: this doesn't check it", () => {
    shown();

    expect(screen.getByTestId("receipt-viewer")).toHaveTextContent(
      "The digests aren't checked here",
    );
    expect(screen.queryByText(/verified/i)).toBeNull();
  });

  it("shows a read with no slot as a gap", () => {
    shown({ receipt: { ...receipt, anchor: null } });

    expect(screen.getByText("Slot").closest("[data-empty]")).toHaveTextContent("none");
  });

  it("opens what it is about, and the file with the bytes", () => {
    const onOpenEntity = vi.fn();
    const onOpenFile = vi.fn();
    const entity = { kind: "wallet", id: A, label: "WAL-001" } as const;
    shown({ entities: [entity], response: "receipts/a.response.json", onOpenEntity, onOpenFile });
    fireEvent.click(screen.getByTestId("entity-chip"));
    fireEvent.click(screen.getByTestId("receipt-chip"));

    expect(onOpenEntity).toHaveBeenCalledExactlyOnceWith(entity);
    expect(onOpenFile).toHaveBeenCalledExactlyOnceWith("receipts/a.response.json");
  });

  it("says when there is none, when it loads, and why it couldn't be read", () => {
    const onRetry = vi.fn();
    shown({ receipt: null });
    expect(screen.getByTestId("empty-state")).toHaveTextContent("No receipt");
    cleanup();

    shown({ loading: true });
    expect(screen.getByTestId("loading-state")).toBeInTheDocument();
    expect(screen.queryByText("getTransaction")).toBeNull();
    cleanup();

    shown({ error: "EACCES", onRetry });
    expect(screen.getByRole("alert")).toHaveTextContent("EACCES");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe("what a receipt is about", () => {
  it("is what it asked for, then the wallets that transaction touches", () => {
    expect(entitiesOf(receipt, index).map(({ kind, id }) => `${kind} ${id}`)).toEqual([
      `tx ${SIGNATURE}`,
      `wallet ${B}`,
      `wallet ${A}`,
    ]);
  });

  it("is still the transaction when the case doesn't hold it", () => {
    expect(entitiesOf(receipt, buildIndex([]))).toEqual([{ kind: "tx", id: SIGNATURE }]);
    expect(entitiesOf({ ...receipt, params: ["confirmed"] }, index)).toEqual([]);
  });
});

describe("the receipt tab", () => {
  const path = `receipts/${"2".repeat(64)}.json`;
  const item = { type: "file", id: path, title: path };

  it("knows a receipt's file from the response beside it", () => {
    expect(isReceiptFile(path)).toBe(true);
    expect(isReceiptFile(path.replace(".json", ".response.json"))).toBe(false);
    expect(isReceiptFile("notes/a.json")).toBe(false);
  });

  it("reads the file, and opens the wallets it finds in the case", async () => {
    const read = vi.fn(async () => new TextEncoder().encode(JSON.stringify(receipt)));
    const onOpen = vi.fn();
    show(<ReceiptTab item={item} index={index} read={read} onOpen={onOpen} />);
    expect(screen.getByTestId("loading-state")).toBeInTheDocument();
    const chips = await screen.findAllByTestId("entity-chip");
    fireEvent.click(chips[1] as HTMLElement);

    expect(read).toHaveBeenCalledExactlyOnceWith(path);
    expect(onOpen).toHaveBeenCalledExactlyOnceWith({ type: "wallet", id: B, title: B });
  });

  it("says why a file isn't a receipt, and reads it again when asked", async () => {
    const read = vi.fn(async () => new TextEncoder().encode("{}"));
    show(<ReceiptTab item={item} index={null} read={read} onOpen={none} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("digest");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("alert");

    expect(read).toHaveBeenCalledTimes(2);
  });
});
