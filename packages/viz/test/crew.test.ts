import { buildIndex, type CaseFile, type CaseIndex, nodeId } from "@burn/case-model";
import { type GeneratedCrew, generateCrew } from "@burn/fixtures/crew";
import { beforeAll, describe, expect, it } from "vitest";
import { type CrewProjection, projectCrew, SERVICE_PAYS } from "../src/projections/crew";

const wallet = (address: string) => nodeId.wallet("solana", address);
const token = (mint: string) => nodeId.token("solana", mint);

describe("projectCrew on the crew fixture", () => {
  let crew: GeneratedCrew;
  let index: CaseIndex;
  let projection: CrewProjection;
  beforeAll(async () => {
    crew = await generateCrew(1);
    index = buildIndex(crew.files);
    projection = projectCrew(index);
  });
  const behind = (backing: string) => crew.launches.filter((launch) => launch.backing === backing);

  it("finds the backer behind its launches and no others, then the service, marked as one", () => {
    expect(projection.backers.map(({ id }) => id)).toEqual([
      wallet(crew.backer),
      wallet(crew.service),
    ]);
    const [backer, service] = projection.backers;
    for (const [found, backing] of [
      [backer, "crew"],
      [service, "service"],
    ] as const)
      expect(found?.marks.map(({ launch, steps }) => [launch, steps])).toEqual(
        behind(backing).map(({ mint, steps }) => [token(mint), steps]),
      );
    expect(backer).toMatchObject({ likelyService: false, rule: "Pays 9 wallets in this case" });
    expect(service).toMatchObject({
      likelyService: true,
      rule: "Pays 42 wallets in this case: likely a service",
    });
  });

  it("gives each mark the transfers that say so, in time order and before the launch", () => {
    const { graph } = index;
    const launches = new Map(projection.launches.map((launch) => [launch.id, launch]));
    for (const backer of projection.backers)
      for (const { launch, steps } of backer.marks) {
        const { path, least } = projection.reason(backer.id, launch) ?? { path: [], least: null };
        expect(path).toHaveLength(steps);
        const { time, creators } = launches.get(launch) ?? { time: null, creators: [] };
        let at = backer.id;
        let since = Number.NEGATIVE_INFINITY;
        const amounts: bigint[] = [];
        for (const id of path) {
          const edge = graph.getEdgeAttributes(id);
          if (edge.kind !== "funds" || edge.firstSeen === null) throw new Error(id);
          expect(edge.from).toBe(at);
          expect(Date.parse(edge.firstSeen)).toBeGreaterThanOrEqual(since);
          since = Date.parse(edge.firstSeen);
          at = edge.to;
          amounts.push(edge.amount.units);
        }
        expect(creators).toEqual([at]);
        expect(since).toBeLessThanOrEqual(time ?? Number.NEGATIVE_INFINITY);
        expect(least).toBe(amounts.sort((a, b) => Number(a - b))[0] ?? null);
      }
  });

  it("lists every launch in time order and says which can't be traced", () => {
    expect(projection.launches.map(({ id }) => id)).toEqual(
      crew.launches.map(({ mint }) => token(mint)),
    );
    const trace = { crew: "funded", service: "funded", late: "paid-after", none: "no-funds" };
    expect(projection.launches.map((launch) => launch.trace)).toEqual(
      crew.launches.map(({ backing }) => trace[backing]),
    );
    expect(projection.launches.filter(({ creatorUnsure }) => creatorUnsure)).toHaveLength(6);
  });

  it("doesn't depend on the order the files load in", () => {
    const again = projectCrew(buildIndex([...crew.files].reverse()));
    expect(again.launches).toEqual(projection.launches);
    expect(again.backers).toEqual(projection.backers);
    for (const { id, marks } of projection.backers)
      for (const { launch } of marks)
        expect(again.reason(id, launch)).toEqual(projection.reason(id, launch));
  });
});

describe("projectCrew's rules", () => {
  const [backer, mid, one, two, top, mintA, mintB] = [
    "6fc6XBh5fpoFXDAwvMPakBt8w9U13L7VxrSce2uFpi39",
    "2b5NhFxybtLo5w4mPEqbx5CsfrA861cBYumvWnJ2uCoo",
    "7biWg5uJmRLzerGHEz8tFd74uaMrNBf2MTeea6g6Cd9o",
    "EiSzonxXNpK622F4pKiWUjuUk3upJ8LsFYyydUqA5VQJ",
    "GJdEHyna9U9Ha1dFvR31CPkffHiUjbXN7iyAGZnD8nYU",
    "61A7i2ckXBphMFoadE6AsdkTP4WaZEtotnjsUgSBY3An",
    "5dfqSuC3vX2u3W1dpkeTAJ96SSsdJxu2EWZkVo8q8BaG",
  ] as const;
  const at = (hour: number) => `2026-06-01T${String(hour).padStart(2, "0")}:00:00Z`;
  type Row = [from: string, to: string, hour: number | null, lamports?: string];
  const table = (rows: Row[]): CaseFile => ({
    path: "transfers.csv",
    content: [
      "block_time,source,target,lamports",
      ...rows.map(([from, to, hour, amount = "5000000"]) =>
        [hour === null ? "" : at(hour), from, to, amount].join(","),
      ),
    ].join("\n"),
  });
  const launches = (
    items: { mint: string; creator: string; created?: string }[] = [
      { mint: mintA, creator: one, created: at(10) },
      { mint: mintB, creator: two, created: at(20) },
    ],
  ): CaseFile => ({ path: "launches.json", content: JSON.stringify(items) });
  const project = (...files: CaseFile[]) => projectCrew(buildIndex(files));
  const found = ({ backers }: CrewProjection) =>
    backers.map(({ id, marks }) => [id, marks.map(({ steps }) => steps)]);
  const traces = (projection: CrewProjection) => projection.launches.map(({ trace }) => trace);

  it("follows money only while it could still have paid for the launch", () => {
    // The backer paid the middle wallet at 9, but it had already paid the creator at 8.
    const rows: Row[] = [
      [backer, mid, 9],
      [mid, one, 8],
      [backer, two, 15],
    ];
    expect(found(project(table(rows), launches()))).toEqual([]);
    rows.push([backer, mid, 7]);
    expect(found(project(table(rows), launches()))).toEqual([[wallet(backer), [2, 1]]]);
  });

  it("says when a mark can't do without a transfer that names no transaction", () => {
    const signed = (digit: string) => digit.repeat(87);
    const rows = (
      ...all: [signature: string, from: string, to: string, hour: number][]
    ): CaseFile => ({
      path: "transfers.csv",
      content: [
        "signature,block_time,source,target,lamports",
        ...all.map(([signature, from, to, hour]) =>
          [signature, at(hour), from, to, "5000000"].join(","),
        ),
      ].join("\n"),
    });
    const marked = (projection: CrewProjection) =>
      projection.backers.map(({ marks }) => marks.map(({ reported }) => reported));
    const some = project(
      rows([signed("5"), backer, one, 8], [signed("6"), backer, mid, 7], ["", mid, two, 8]),
      launches(),
    );
    expect(some.reported).toBe(1);
    expect(marked(some)).toEqual([[false, true]]);
    expect(some.reason(wallet(backer), token(mintB))?.reported).toBe(1);

    // As near by a signed payment: that one is the reason, though the other left later.
    const both = project(
      rows([signed("5"), backer, one, 8], [signed("6"), backer, two, 7], ["", backer, two, 8]),
      launches(),
    );
    expect(marked(both)).toEqual([[false, false]]);
    expect(both.reason(wallet(backer), token(mintB))?.reported).toBe(0);
  });

  it("counts a payment known only by its day as before a launch that day, and says so", () => {
    const paid = (day: string): CaseFile => ({
      path: "transfers.csv",
      content: `date_time,source,target,sol\n${day},${backer},${one},1\n${day},${backer},${two},1`,
    });
    expect(found(project(paid("2026-06-01"), launches()))).toEqual([[wallet(backer), [1, 1]]]);
    expect(found(project(paid("2026-06-02"), launches()))).toEqual([]);

    const days = launches([
      { mint: mintA, creator: one, created: "2026-06-01" },
      { mint: mintB, creator: two, created: "2026-06-02" },
    ]);
    const rows: Row[] = [
      [backer, one, 23],
      [backer, two, 23],
    ];
    const crew = project(table(rows), days);
    expect(found(crew)).toEqual([[wallet(backer), [1, 1]]]);
    expect(crew.launches.map(({ time, dayOnly }) => [time, dayOnly])).toEqual([
      [Date.UTC(2026, 5, 1), true],
      [Date.UTC(2026, 5, 2), true],
    ]);
  });

  it("counts a payment in the launch's own second, and stops after three transfers, nearest first", () => {
    const rows: Row[] = [
      [top, backer, 1],
      [backer, mid, 2],
      [mid, one, 10],
      [mid, two, 20],
    ];
    expect(found(project(table(rows), launches()))).toEqual([
      [wallet(mid), [1, 1]],
      [wallet(backer), [2, 2]],
      [wallet(top), [3, 3]],
    ]);
    rows[0] = [desk(1), top, 1];
    rows.push([top, backer, 1]);
    expect(found(project(table(rows), launches())).some(([id]) => id === wallet(desk(1)))).toBe(
      false,
    );
  });

  it("finds a wallet that launched twice itself, with no transfers and no times needed", () => {
    const projection = project(
      launches([
        { mint: mintA, creator: one },
        { mint: mintB, creator: one, created: at(20) },
      ]),
    );
    expect(projection.backers).toMatchObject([
      { id: wallet(one), marks: [{ steps: 0 }, { steps: 0 }] },
    ]);
    expect(projection.reason(wallet(one), token(mintA))).toEqual({
      path: [],
      least: null,
      reported: 0,
    });
    expect(projection.reason(wallet(two), token(mintA))).toBeNull();
    expect(projection.launches.map(({ time }) => time)).toEqual([Date.parse(at(20)), null]);
    expect(traces(projection)).toEqual(["no-funds", "undated-launch"]);
  });

  it("tells apart the reasons a launch can't be traced", () => {
    const trace = (rows: Row[], launch: Parameters<typeof launches>[0]) =>
      traces(project(table(rows), launches(launch)))[0];
    const dated = [{ mint: mintA, creator: one, created: at(10) }];
    expect(trace([[backer, one, 9]], dated)).toBe("funded");
    expect(trace([[backer, one, 11]], dated)).toBe("paid-after");
    expect(trace([[backer, one, null]], dated)).toBe("undated-funds");
    expect(trace([[one, backer, 9]], dated)).toBe("no-funds");
    expect(trace([[backer, one, 9]], [{ mint: mintA, creator: one }])).toBe("undated-launch");
    expect(trace([], [{ mint: mintA, creator: "WAL-404", created: at(10) }])).toBe(
      "unknown-creator",
    );
  });

  it("never links launches by a creator the case can't name an address for", () => {
    const creator = "WAL-404";
    expect(
      project(
        launches([
          { mint: mintA, creator, created: at(10) },
          { mint: mintB, creator, created: at(20) },
        ]),
      ).backers,
    ).toEqual([]);
  });

  it("still doesn't when a transaction note pays that same record id", () => {
    const creator = "WAL-404";
    const note: CaseFile = {
      path: "TX-001.md",
      content: [
        "---",
        "type: transaction",
        "id: TX-001",
        "signature: Y9b2JhE6JpEQqCBJMCfp2jqpQz8vRq8V1zSoqXUDAGxCaQac68D298WNLdsB1VibQoRHqx1ddDqWvPkcDCdoKgb",
        `timestamp: ${at(5)}`,
        `from_wallet: ${backer}`,
        `to_wallet: "[[${creator}]]"`,
        "amount_lamports: 5000000",
        "---",
        "# TX-001",
      ].join("\n"),
    };
    const files = [
      note,
      launches([
        { mint: mintA, creator, created: at(10) },
        { mint: mintB, creator, created: at(20) },
      ]),
    ];
    expect(buildIndex(files).edgesByKind.get("funds")?.size).toBe(1);
    const projection = project(...files);
    expect(projection.backers).toEqual([]);
    expect(traces(projection)).toEqual(["unknown-creator", "unknown-creator"]);
  });

  it("makes no link from an empty transfer, or one the case only derives", () => {
    const pay = (amount: string) =>
      project(
        table([
          [backer, one, 9, amount],
          [backer, two, 19, amount],
        ]),
        launches(),
      );
    expect(found(pay("5000000"))).toHaveLength(1);
    expect(found(pay("0"))).toEqual([]);

    const index = buildIndex([
      table([
        [backer, one, 9],
        [backer, two, 19],
      ]),
      launches(),
    ]);
    const [edge] = index.graph.edges(wallet(backer), wallet(one));
    index.graph.setEdgeAttribute(edge as string, "tier", "derived");
    expect(projectCrew(index).backers).toEqual([]);
    index.graph.setEdgeAttribute(edge as string, "tier", "observed");
    expect(projectCrew(index).backers).toHaveLength(1);
    index.graph.updateEdgeAttributes(
      edge as string,
      (each) =>
        ({ ...each, amount: { chain: "solana", asset: mintA, units: 5n, decimals: 6 } }) as never,
    );
    expect(projectCrew(index).backers).toEqual([]);
  });

  it("marks a likely service from the count of wallets it pays, and puts it last", () => {
    const rows = (others: number): Row[] => [
      [backer, one, 9],
      [backer, two, 19],
      ...Array.from({ length: others }, (_, n): Row => [backer, desk(n + 1), 12]),
    ];
    const service = (others: number) =>
      project(table(rows(others)), launches()).backers[0]?.likelyService;
    expect(service(SERVICE_PAYS - 3)).toBe(false);
    expect(service(SERVICE_PAYS - 2)).toBe(true);
  });

  it("finds what trying every path finds, on random cases", () => {
    const people = [backer, mid, one, two, top];
    let state = 7;
    const pick = (below: number) => {
      state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
      return (state >>> 8) % below;
    };
    let marked = 0;
    for (let round = 0; round < 300; round++) {
      const rows = Array.from(
        { length: 3 + pick(12) },
        (): Row => [people[pick(5)] as string, people[pick(5)] as string, pick(24)],
      );
      const items = [mintA, mintB].map((mint) => ({
        mint,
        creator: people[pick(5)] as string,
        created: at(pick(24)),
      }));
      /** The fewest transfers from `from` to `to`, each no later than the next and none after `by`. */
      const fewest = (from: string, to: string, by: number, left = 3): number => {
        if (from === to) return 0;
        if (left === 0) return Number.POSITIVE_INFINITY;
        return Math.min(
          Number.POSITIVE_INFINITY,
          ...rows
            .filter(
              ([sender, receiver, hour]) =>
                receiver === to && sender !== to && hour !== null && hour <= by,
            )
            .map(([sender, , hour]) => 1 + fewest(from, sender, hour as number, left - 1)),
        );
      };
      const expected = new Map<string, Map<string, number>>();
      for (const person of people) {
        const marks = new Map<string, number>();
        for (const { mint, creator, created } of items) {
          const steps = fewest(person, creator, Number(created.slice(11, 13)));
          if (steps <= 3) marks.set(token(mint), steps);
        }
        if (marks.size === 2) expected.set(wallet(person), marks);
      }
      const { backers, reason } = project(table(rows), launches(items));
      const actual = new Map(
        backers.map(({ id, marks }) => [id, new Map(marks.map((m) => [m.launch, m.steps]))]),
      );
      expect(actual, `round ${round}`).toEqual(expected);
      for (const [id, marks] of expected)
        for (const [launch, steps] of marks) {
          expect(reason(id, launch)?.path).toHaveLength(steps);
          marked++;
        }
    }
    expect(marked).toBeGreaterThan(300);
  });
});

/** The nth of a run of made-up addresses: 32 bytes, the last one counting up. */
function desk(n: number): string {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  return `${"1".repeat(31)}${alphabet[n]}`;
}
