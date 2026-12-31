// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { type ChainReader, type Done, type Endpoint, ReadWallet } from "./ReadWallet";

afterEach(cleanup);

const WALLET = "ping6gwBZx1ccMMFyLgkVSupUmujYrFidEXuNRPq989";
const URL_WITH_KEY = "https://mainnet.example.com/?api-key=SECRET";
const helius: Endpoint = { provider: "example.com", network: "mainnet-beta" };
const all: Done = { read: 20, of: 20, transfers: 31, gaps: [], stopped: false };

function reader(over: Partial<ChainReader> = {}) {
  return {
    endpoint: vi.fn(async (): Promise<Endpoint | null> => null),
    giveEndpoint: vi.fn(async () => helius),
    read: vi.fn(async () => all),
    stop: vi.fn(async () => {}),
    open: vi.fn(async () => {}),
    ...over,
  } satisfies ChainReader;
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

it("checks the RPC URL, reads the wallet and opens the case", async () => {
  const chain = reader();
  const onClose = vi.fn();
  render(<ReadWallet chain={chain} onClose={onClose} />);
  await screen.findByLabelText("RPC URL");
  expect(screen.getByRole("button", { name: "Read" })).toHaveAttribute("aria-disabled", "true");
  type("RPC URL", URL_WITH_KEY);
  type("Wallet or transaction", ` ${WALLET} `);
  fireEvent.click(screen.getByRole("radio", { name: "20" }));
  press("Read");
  await waitFor(() => expect(chain.open).toHaveBeenCalledOnce());
  expect(chain.giveEndpoint).toHaveBeenCalledWith(URL_WITH_KEY);
  // Named after the wallet when nobody names it.
  const ask = { target: WALLET, limit: 20, name: "Wallet ping-q989" };
  expect(chain.read).toHaveBeenCalledWith(ask, expect.any(Function));
  expect(onClose).toHaveBeenCalledOnce();
});

it("keeps nothing of the URL once it is accepted, and says whose it is", async () => {
  const chain = reader({ read: vi.fn(async () => Promise.reject("There is already a case.")) });
  const { container } = render(<ReadWallet chain={chain} onClose={() => {}} />);
  await screen.findByLabelText("RPC URL");
  type("RPC URL", URL_WITH_KEY);
  type("Wallet or transaction", WALLET);
  fireEvent.keyDown(screen.getByLabelText("Wallet or transaction"), { key: "Enter" });
  expect(await screen.findByRole("alert")).toHaveTextContent("There is already a case.");
  expect(screen.getByText("example.com, mainnet-beta")).toBeVisible();
  press("Change the RPC URL");
  expect(screen.getByLabelText("RPC URL")).toHaveValue("");
  expect(container.innerHTML).not.toContain("SECRET");
  // What was typed for the rest is still there to try again with.
  expect(screen.getByLabelText("Wallet or transaction")).toHaveValue(WALLET);
});

it("says how far it is, and stops", async () => {
  let finish = (_: Done) => {};
  const chain = reader({
    endpoint: async () => helius,
    read: vi.fn((_, onProgress) => {
      onProgress({ read: 7, of: 20, transfers: 1 });
      return new Promise<Done>((resolve) => {
        finish = resolve;
      });
    }),
  });
  render(<ReadWallet chain={chain} onClose={() => {}} />);
  await screen.findByText("example.com, mainnet-beta");
  type("Wallet or transaction", WALLET);
  press("Read");
  expect(await screen.findByText("7 of 20 transactions, 1 transfer")).toBeVisible();
  expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "35");
  press("Stop");
  expect(chain.stop).toHaveBeenCalledOnce();
  finish({ read: 8, of: 20, transfers: 2, gaps: [], stopped: true });
  expect(await screen.findByRole("heading", { name: "Stopped" })).toBeVisible();
  expect(chain.open).not.toHaveBeenCalled();
  press("Open the case");
  await waitFor(() => expect(chain.open).toHaveBeenCalledOnce());
});

it("lists what couldn't be read before the case opens", async () => {
  const gaps = ["transaction abc: timed out"];
  const chain = reader({
    endpoint: async () => helius,
    read: vi.fn(async () => ({ ...all, read: 19, gaps })),
  });
  render(<ReadWallet chain={chain} onClose={() => {}} />);
  await screen.findByText("example.com, mainnet-beta");
  type("Wallet or transaction", WALLET);
  press("Read");
  await screen.findByRole("heading", { name: "1 read couldn't be finished" });
  expect(screen.getByRole("listitem")).toHaveTextContent("timed out");
  expect(chain.open).not.toHaveBeenCalled();
});

it("adds to the open case when asked to, and only when there is one", async () => {
  const chain = reader({ endpoint: async () => helius });
  const { rerender } = render(<ReadWallet chain={chain} onClose={() => {}} />);
  await screen.findByText("example.com, mainnet-beta");
  expect(screen.queryByRole("radio", { name: "A new case" })).toBeNull();
  rerender(<ReadWallet chain={chain} openCase="The desk" onClose={() => {}} />);
  type("Wallet or transaction", WALLET);
  fireEvent.click(screen.getByRole("radio", { name: "The desk" }));
  expect(screen.queryByLabelText("Name of the case")).toBeNull();
  press("Read");
  await waitFor(() => expect(chain.read).toHaveBeenCalled());
  expect(chain.read).toHaveBeenCalledWith(
    { target: WALLET, limit: 100, name: null },
    expect.any(Function),
  );
});

it("doesn't ask how many transactions one transaction is", async () => {
  render(<ReadWallet chain={reader()} onClose={() => {}} />);
  await screen.findByLabelText("RPC URL");
  expect(screen.getByRole("group", { name: "Latest transactions" })).toBeVisible();
  type("Wallet or transaction", "5".repeat(88));
  expect(screen.queryByRole("group", { name: "Latest transactions" })).toBeNull();
});

it("stops when its tab is closed", async () => {
  const chain = reader({ endpoint: async () => helius, read: () => new Promise<Done>(() => {}) });
  const { unmount } = render(<ReadWallet chain={chain} onClose={() => {}} />);
  await screen.findByText("example.com, mainnet-beta");
  type("Wallet or transaction", WALLET);
  press("Read");
  await screen.findByRole("progressbar");
  unmount();
  expect(chain.stop).toHaveBeenCalledOnce();
});
