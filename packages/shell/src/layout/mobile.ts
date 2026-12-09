// BW-02-10: under `bp-mobile` the frame switches to its mobile arrangement (08-guardrails,
// "Mobile"). Frame and Workspace each read the same media query, so they always agree.
import { breakpoints } from "@burn/tokens";
import { useSyncExternalStore } from "react";

/** True under `bp-mobile`, the same width the tokens name. */
export const mobileQuery = `(width < ${breakpoints.bpMobile}px)`;

// Without media queries (jsdom, say) the frame keeps its desktop arrangement.
const query = () =>
  typeof window.matchMedia === "function" ? window.matchMedia(mobileQuery) : undefined;

function subscribe(onChange: () => void) {
  const list = query();
  list?.addEventListener("change", onChange);
  return () => list?.removeEventListener("change", onChange);
}

const isMobile = () => query()?.matches ?? false;

/** Whether the frame uses the mobile arrangement. */
export function useMobileLayout() {
  return useSyncExternalStore(subscribe, isMobile, () => false);
}
