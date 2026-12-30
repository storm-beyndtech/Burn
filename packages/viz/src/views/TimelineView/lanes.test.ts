import { buildIndex } from "@burn/case-model";
import { describe, expect, it } from "vitest";
import { projectTimeline } from "../../projections/timeline";
import { fullAt, heightOf, jobsIn, type Move, pickLanes, walletLanes } from "./lanes";

const [A, B, C, D] = ["A", "B", "C", "D"].map((letter) => letter.repeat(43)) as [
  string,
  string,
  string,
  string,
];
const id = (address: string) => `wallet:solana:${address}`;
const signature = (digit: number) => String(digit).repeat(87);
const index = buildIndex([
  {
    path: "transfers/one.csv",
    content: [
      "signature,block_time,from_address,to_address,lamports",
      `${signature(4)},2026-06-01T00:00:00Z,${A},${B},100`,
      `${signature(3)},2026-06-02T00:00:00Z,${B},${C},25`,
      `,2026-06-03T00:00:00Z,${B},${D},400`,
      `${signature(5)},2026-06-04T00:00:00Z,${A},${C},100`,
      `${signature(6)},2026-06-05T00:00:00Z,${B},${C},1`,
      "",
    ].join("\n"),
  },
]);
const { events } = projectTimeline(index).current;
const lanes = walletLanes(index, events);
const lane = (address: string) => lanes.find((each) => each.id === id(address));

describe("wallets in time", () => {
  it("runs from a wallet's first money to its last, the busiest wallet first", () => {
    expect(lanes.map((each) => each.id)).toEqual([B, C, A, D].map(id));
    expect(lane(B)).toMatchObject({
      first: Date.parse("2026-06-01T00:00:00Z"),
      last: Date.parse("2026-06-05T00:00:00Z"),
      received: 1,
      sent: 3,
    });
  });

  it("knows who paid it first, and that nobody did", () => {
    expect(lane(A)?.funded).toBeNull();
    expect(lane(B)?.funded).toEqual({ by: id(A), time: Date.parse("2026-06-01T00:00:00Z") });
    expect(lane(C)?.funded?.by).toBe(id(B));
  });

  it("shows what is selected however quiet it is, then the busiest, in the order they appear", () => {
    const ids = (selected: string[], room: number) =>
      pickLanes(lanes, room, new Set(selected.map(id))).map((each) => each.id);
    expect(ids([], 3)).toEqual([A, B, C].map(id));
    expect(ids([D], 2)).toEqual([B, D].map(id));
    expect(ids([D], 0)).toEqual([]);
  });

  it("marks a transfer with no signature, and measures bars within one asset", () => {
    expect(lane(D)?.moves.map(({ look }) => look)).toEqual(["reported"]);
    const move = lane(D)?.moves[0] as Move;
    const of = (units: bigint, asset = "SOL") =>
      heightOf(
        { ...move, amount: { ...move.amount, units, asset } as Move["amount"] },
        fullAt(lanes),
      );
    expect(of(400n)).toBe(1);
    expect(of(100n)).toBeCloseTo(0.5);
    // More than a full bar is a full bar, and another asset is never set against this one.
    expect(of(40_000n)).toBe(1);
    expect(of(400n, "OTHER")).toBe(0);
  });

  it("measures figures given as read by what they say, not by the digits they were written with", () => {
    const move = lane(D)?.moves[0] as Move;
    const read = (units: bigint, decimals: number) => ({
      ...move,
      look: "observed" as Move["look"],
      amount: {
        chain: "ethereum",
        asset: "ETH",
        units,
        decimals,
        displayed: true,
      } as Move["amount"],
    });
    const [large, small] = [read(400n, 0), read(10_025n, 2)];
    const full = fullAt([{ ...(lane(D) as (typeof lanes)[number]), moves: [large, small] }]);
    expect(heightOf(large, full)).toBe(1);
    expect(heightOf(small, full)).toBeCloseTo(Math.sqrt(100.25 / 400));
  });

  it("gives a wallet the job the map gives it", () => {
    expect(jobsIn(index, [id(D)]).get(id(D))?.kind).toBe("end-of-trail");
  });
});
