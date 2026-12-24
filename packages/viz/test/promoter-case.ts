import { addressMaker, seeded, signature } from "@burn/fixtures";

/**
 * A made-up promoter case, small enough to read by eye (ADR-044's sketches): one funder pays a
 * promoter, then two days later stages 24 buyers through three wallets, who all buy within ten
 * seconds; 40 members of the public follow; the buyers send their proceeds to one collector, which
 * cashes out six hours on. Bursts of seconds between waits of days, a crowd, and one way out.
 * Every wallet, time and amount is synthetic. With `reported`, what follows the buyers' trades names
 * no transaction, as in a case whose investigator kept no signatures for it.
 */
export const PROMOTER_NAMES = [
  "FUNDER",
  "PROMOTER",
  "STAGE-1",
  "STAGE-2",
  "STAGE-3",
  "POOL",
  "COLLECTOR",
  "EXCHANGE",
] as const;
export type PromoterName = (typeof PROMOTER_NAMES)[number];

const SECOND = 1000;
const HOUR = 3_600_000;
const START = Date.parse("2026-05-01T12:00:00Z");
/** The staging starts two days after the promoter is paid. */
export const PROMOTER_LAUNCH = START + 48 * HOUR;

export function promoterCase(reported = false) {
  const random = seeded(44);
  const address = addressMaker(random);
  const named = Object.fromEntries(PROMOTER_NAMES.map((name) => [name, address()])) as Record<
    PromoterName,
    string
  >;
  const buyers = Array.from({ length: 24 }, address);
  const crowd = Array.from({ length: 40 }, address);
  const rows: string[] = [];
  let unsigned = false;
  const pay = (time: number, from: string, to: string, sol: number) => {
    const signed = signature(random);
    rows.push(
      [
        unsigned ? "" : signed,
        new Date(time).toISOString(),
        from,
        to,
        "transfer",
        String(Math.round(sol * 1e9)),
      ].join(","),
    );
  };
  const stages = [named["STAGE-1"], named["STAGE-2"], named["STAGE-3"]];

  pay(START, named.FUNDER, named.PROMOTER, 40);
  stages.forEach((stage, at) => {
    pay(PROMOTER_LAUNCH + at * 20 * SECOND, named.FUNDER, stage, 16);
  });
  buyers.forEach((buyer, at) => {
    pay(PROMOTER_LAUNCH + 90 * SECOND + at * 10 * SECOND, stages[at >> 3] as string, buyer, 2);
  });
  buyers.forEach((buyer, at) => {
    pay(PROMOTER_LAUNCH + 600 * SECOND + Math.floor(at / 3) * SECOND, buyer, named.POOL, 1.9);
  });
  crowd.forEach((person, at) => {
    pay(PROMOTER_LAUNCH + 660 * SECOND + at * 7 * SECOND, person, named.POOL, 0.5);
  });
  unsigned = reported;
  buyers.forEach((buyer, at) => {
    pay(PROMOTER_LAUNCH + 900 * SECOND + at * 2 * SECOND, buyer, named.COLLECTOR, 3);
  });
  pay(PROMOTER_LAUNCH + 7 * HOUR, named.COLLECTOR, named.EXCHANGE, 71);

  const files = [
    {
      path: "data/derived/transfers.csv",
      content: `signature,block_time,from_address,to_address,kind,lamports\n${rows.join("\n")}\n`,
    },
    ...PROMOTER_NAMES.map((name) => ({
      path: `entities/wallets/${name}.md`,
      content: `---\ntype: wallet\nid: ${name}\naddress: ${named[name]}\nevidence_state: observed\n---\n# ${name}\n`,
    })),
  ];
  return { files, named, buyers, crowd };
}
