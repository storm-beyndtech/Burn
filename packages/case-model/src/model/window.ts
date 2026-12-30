import type { CoverageRecord } from "../schema/coverage";
import type { WindowSummary } from "../schema/window";

/**
 * Whether a case file belongs to a window (ADR-053). A few minutes of a chain are more transfers
 * than the graph is built for, and hardly any concern the case, so indexing a case leaves them out.
 * To ask about a window, hand its tables to `buildIndex`.
 */
export const isWindowFile = (path: string): boolean => path.startsWith("windows/");

/**
 * What a window covers, as coverage records an evidence query can take: one for each unbroken run,
 * so a gap between two runs is a gap in the answer. Each is for every account.
 *
 * A window with a transaction that couldn't be decoded is never complete: that transaction may be
 * the one the question is about.
 */
export function windowCoverage(window: WindowSummary): CoverageRecord[] {
  const receipts = new Set([...window.from.receipts, ...window.to.receipts]);
  if (window.closedBy) receipts.add(window.closedBy.receipt);
  return window.settled.flatMap(({ fromTime, toTime }) =>
    fromTime === null || toTime === null
      ? []
      : [
          {
            version: 1 as const,
            method: "getBlock",
            network: window.network,
            provider: "unknown",
            scope: { accounts: "every" as const, tokenAccounts: "included" as const },
            interval: { unit: "time" as const, from: fromTime, to: toTime },
            commitment: window.finality,
            ...(window.undecoded
              ? {
                  pagination: "stopped" as const,
                  stopReason: "error" as const,
                  skipped: [
                    { reason: "a transaction that couldn't be decoded", count: window.undecoded },
                  ],
                }
              : { pagination: "complete" as const, skipped: [] }),
            receipts: [...receipts],
          },
        ],
  );
}
