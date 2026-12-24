import { useState } from "react";

/**
 * The first `cap` of a list, and a call that shows `step` more. A list barely longer than that is
 * shown whole: a button that reveals one row costs a row. A new list starts short again.
 */
export function useCapped<T>(items: readonly T[], cap: number, step = 25) {
  const [asked, setAsked] = useState({ items, count: cap });
  const asks = asked.items === items ? asked.count : cap;
  const count = items.length - asks <= 2 ? items.length : asks;
  const left = Math.max(0, items.length - count);
  return {
    shown: items.slice(0, count),
    left,
    next: Math.min(step, left),
    more: () => setAsked({ items, count: asks + step }),
  };
}
