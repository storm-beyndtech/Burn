import { describe, expect, it } from "vitest";
import { type JobKind, jobOf, jobsOf } from "./jobs";

describe("jobOf", () => {
  it.each<[number, number, JobKind]>([
    [0, 0, "unknown"],
    [0, 4, "money-in"],
    [1, 8, "pays-out"],
    [1, 2, "passes-on"],
    [24, 1, "collects"],
    [64, 0, "collects"],
    [1, 0, "end-of-trail"],
    [4, 0, "end-of-trail"],
    // Busy both ways, or not quite a fan: no rule fits, and it says so.
    [30, 28, "unknown"],
    [3, 4, "unknown"],
  ])("received from %i and paid %i: %s", (from, to, kind) => {
    expect(jobOf(from, to).kind).toBe(kind);
  });

  it("gives every job its rule in words, with the counts it read", () => {
    expect(jobOf(24, 1).rule).toBe("Received from 24 wallets and paid 1");
    expect(jobOf(1, 0).rule).toBe("Received from 1 wallet; no payment out on record");
    expect(jobOf(0, 4).rule).toBe("Paid 4 wallets; nothing on record funded it");
    expect(jobOf(30, 28).rule).toBe("Received from 30 wallets and paid 28: no single job fits");
    expect(jobOf(0, 0).rule).toBe("No funds on record");
  });
});

describe("jobsOf", () => {
  it("counts wallets, not links, and ignores a wallet paying itself", () => {
    const jobs = jobsOf(
      ["a", "b", "c"],
      [
        { from: "a", to: "b" },
        { from: "a", to: "b" },
        { from: "b", to: "b" },
      ],
    );
    expect(jobs.get("a")?.rule).toMatch(/^Paid 1 wallet;/);
    expect(jobs.get("b")?.kind).toBe("end-of-trail");
    expect(jobs.get("c")?.kind).toBe("unknown");
  });
});
