import { act, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createSelectionStore, type SelectionStore } from "../src/store/selection";

/**
 * BW-06-06: the cross-view contract (09-visualization). Any view that shows knowledge-graph
 * nodes joins it with a `ContractView`: two views share one selection store, and what the user
 * selects or hovers in one shows in the other, without either importing the other. Its timing
 * budget (08-guardrails, under 16ms in-window) is measured in a real browser by the perf harness.
 */
export interface ContractHandle {
  /** Selects a node the way a user does in this view (a click, a key). */
  select(id: string): void;
  /** Hovers a node the way a user does in this view. */
  hover(id: string | null): void;
  /** The node ids this view shows as selected. */
  selected(): readonly string[];
  /** The node id this view shows as hovered, if any. */
  hovered(): string | null;
}

export interface ContractView {
  name: string;
  /** Renders the view on `store` inside `container` and returns how to drive and read it. */
  mount(store: SelectionStore, container: HTMLElement): ContractHandle;
}

/** Defines the contract's tests for a pair of views, on two node ids both views show. */
export function selectionContract(
  a: ContractView,
  b: ContractView,
  ids: readonly [string, string],
) {
  describe(`selection contract: ${a.name} and ${b.name}`, () => {
    afterEach(cleanup);
    const mountBoth = () => {
      const store = createSelectionStore();
      const left = a.mount(store, document.body.appendChild(document.createElement("div")));
      const right = b.mount(store, document.body.appendChild(document.createElement("div")));
      return { store, left, right };
    };

    it(`a selection in ${a.name} shows in ${b.name}, and back`, () => {
      const { left, right } = mountBoth();
      act(() => left.select(ids[0]));
      expect(right.selected()).toEqual([ids[0]]);
      act(() => right.select(ids[1]));
      expect(left.selected()).toEqual([ids[1]]);
      expect(right.selected()).toEqual([ids[1]]);
    });

    it(`hovering in ${a.name} shows in ${b.name}, apart from the selection`, () => {
      const { left, right } = mountBoth();
      act(() => left.select(ids[0]));
      act(() => left.hover(ids[1]));
      expect(right.hovered()).toBe(ids[1]);
      expect(right.selected()).toEqual([ids[0]]);
      act(() => left.hover(null));
      expect(right.hovered()).toBeNull();
    });

    it(`clearing the store clears both views`, () => {
      const { store, left, right } = mountBoth();
      act(() => left.select(ids[0]));
      act(() => store.getState().clearSelection());
      expect(left.selected()).toEqual([]);
      expect(right.selected()).toEqual([]);
    });
  });
}

/** Reads a `[data-node-id]` element's state the way the dummy views and real views mark it. */
export function readMarked(container: HTMLElement, attribute: "aria-pressed" | "data-hovered") {
  return [...container.querySelectorAll<HTMLElement>("[data-node-id]")]
    .filter((element) => element.getAttribute(attribute) === "true")
    .map((element) => element.dataset.nodeId ?? "");
}
