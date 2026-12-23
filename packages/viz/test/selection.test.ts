import { describe, expect, it } from "vitest";
import { createSelectionStore } from "../src/store/selection";

const W1 = "wallet:solana:7EcDhSYGxXyscszYEp35KHN8vvw3svAuLKTzXwCFLtV";
const W2 = "wallet:solana:9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const TX =
  "tx:solana:5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW";

describe("selection store", () => {
  it("replaces, adds to and toggles the selection, keeping selection order and no repeats", () => {
    const store = createSelectionStore();
    const { select } = store.getState();
    select([W1, W1]);
    expect(store.getState().selectedIds).toEqual([W1]);
    select([W2, TX], "add");
    expect(store.getState().selectedIds).toEqual([W1, W2, TX]);
    select([W2, W1], "add");
    expect(store.getState().selectedIds).toEqual([W1, W2, TX]);
    select([W1], "toggle");
    expect(store.getState().selectedIds).toEqual([W2, TX]);
    select([W1, TX], "toggle");
    expect(store.getState().selectedIds).toEqual([W2, W1]);
    store.getState().clearSelection();
    expect(store.getState().selectedIds).toEqual([]);
  });

  it("keeps hover apart from selection", () => {
    const store = createSelectionStore();
    store.getState().select([W1]);
    store.getState().hover(W2);
    expect(store.getState()).toMatchObject({ selectedIds: [W1], hoveredId: W2 });
    store.getState().hover(null);
    expect(store.getState().hoveredId).toBeNull();
  });

  it("orders a time window's ends and refuses one that isn't two finite times", () => {
    const store = createSelectionStore();
    store.getState().setTimeWindow([2_000, 1_000]);
    expect(store.getState().timeWindow).toEqual([1_000, 2_000]);
    expect(() => store.getState().setTimeWindow([0, Number.NaN])).toThrow(RangeError);
    expect(store.getState().timeWindow).toEqual([1_000, 2_000]);
    store.getState().setTimeWindow(null);
    expect(store.getState().timeWindow).toBeNull();
  });

  it("tells subscribers only about real changes", () => {
    const store = createSelectionStore();
    let calls = 0;
    store.subscribe(() => calls++);
    const { select, hover, setTimeWindow, clearSelection } = store.getState();
    select([W1]);
    select([W1]);
    select([W1], "add");
    hover(W1);
    hover(W1);
    setTimeWindow([1, 2]);
    setTimeWindow([2, 1]);
    clearSelection();
    clearSelection();
    expect(calls).toBe(4);
  });

  it("keeps one replay clock: null for the whole case, a finite time otherwise", () => {
    const store = createSelectionStore();
    let calls = 0;
    store.subscribe(() => calls++);
    expect(store.getState().cursor).toBeNull();
    store.getState().setCursor(1_500);
    store.getState().setCursor(1_500);
    expect(store.getState().cursor).toBe(1_500);
    expect(calls).toBe(1);
    expect(() => store.getState().setCursor(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(store.getState().cursor).toBe(1_500);
    store.getState().setCursor(null);
    expect(store.getState().cursor).toBeNull();
  });

  it("starts a new case from nothing: no selection, hover, window or clock", () => {
    const store = createSelectionStore();
    const { select, hover, setTimeWindow, setCursor, reset } = store.getState();
    select([W1]);
    hover(W1);
    setTimeWindow([1, 2]);
    setCursor(1);
    reset();
    expect(store.getState()).toMatchObject({
      selectedIds: [],
      hoveredId: null,
      timeWindow: null,
      cursor: null,
    });
    let calls = 0;
    store.subscribe(() => calls++);
    store.getState().reset();
    expect(calls).toBe(0);
  });

  it("gives every store its own selection", () => {
    const a = createSelectionStore();
    const b = createSelectionStore();
    a.getState().select([W1]);
    expect(b.getState().selectedIds).toEqual([]);
  });
});
