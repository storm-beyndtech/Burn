import { buildIndex, type FlowCase, importFlowCase } from "@burn/case-model";

/**
 * A synthetic traced flow on EVM chains (ADR-046), in the shape a trace is exported in: two sources,
 * two wallets, a settlement contract, two destinations and one lookalike that sends dust. No key,
 * amount or time here is anyone's.
 */
const key = (byte: string) => `0x${byte.repeat(20)}`;
export const [SOURCE, UNKNOWN, FIRST, SECOND, DEX, ETH_OUT, DAI_OUT, FAKE] = [
  "11",
  "22",
  "33",
  "44",
  "55",
  "66",
  "77",
  "88",
].map(key) as [string, string, string, string, string, string, string, string];
export const wallet = (address: string, chain = "ethereum") => `wallet:${chain}:${address}`;

const [E, B] = ["ethereum", "base"] as const;
let made = 0;
const event = (
  chain: "ethereum" | "base",
  time: string,
  from: string,
  to: string,
  asset: string,
  amount: string,
  amount_units: string,
): FlowCase["events"][number] => ({
  id: `E${++made}`,
  chain,
  timestamp_utc: `2026-12-${time}Z`,
  tx: `0x${made.toString(16).padStart(64, "0")}`,
  from,
  to,
  asset,
  amount,
  amount_units,
});
const events = [
  event(B, "01T00:00:00", UNKNOWN, FIRST, "USDC", "1.5", "1500000"),
  event(E, "02T00:00:00", SOURCE, FIRST, "USDC", "100.0", "100000000"),
  event(E, "02T00:10:00", SOURCE, SECOND, "USDC", "50.0", "50000000"),
  event(E, "02T00:15:00", FAKE, FIRST, "USDC", "0.0001", "100"),
  event(E, "02T00:16:00", FAKE, SECOND, "USDC", "0.0001", "100"),
  event(E, "02T00:20:00", FIRST, DEX, "USDC", "100.0", "100000000"),
  event(E, "02T00:21:00", SECOND, DEX, "USDC", "50.0", "50000000"),
  event(E, "02T00:22:00", DEX, FIRST, "DAI", "99.5", "99500000000000000000"),
  event(E, "02T00:30:00", FIRST, DAI_OUT, "DAI", "99.5", "99500000000000000000"),
  event(E, "02T00:40:00", SECOND, ETH_OUT, "ETH", "0.25", "250000000000000000"),
];

export const flowCase = {
  case: { id: "synthetic-flow", title: "A synthetic flow", scope: "Made up." },
  nodes: [
    { address: SOURCE, role: "coinbase_labelled", label: "Synthetic hot 1", chains: [E] },
    { address: UNKNOWN, role: "source_unlabelled", label: null, chains: [B] },
    { address: FIRST, role: "cluster", label: "cluster 01", chains: [E, B] },
    { address: SECOND, role: "cluster", label: "cluster 02", chains: [E] },
    { address: DEX, role: "dex_settlement", label: "Settlement", chains: [E] },
    { address: ETH_OUT, role: "eth_destination", label: null, chains: [E] },
    { address: DAI_OUT, role: "dai_destination", label: null, chains: [E] },
    { address: FAKE, role: "lookalike", label: null, chains: [E] },
  ],
  events,
  timeline: [
    {
      kind: "onchain",
      timestamp_utc: "2026-12-02T00:00:00Z",
      text: "It starts",
      tx: events[1]?.tx,
    },
    { kind: "onchain", timestamp_utc: "2026-12-02T00:30:00Z", text: "It ends", tx: events[8]?.tx },
    { kind: "public_post", timestamp_utc: "2026-12-02T00:35:00Z", text: "A tracker: it moved" },
  ],
} satisfies FlowCase;

export const flowIndex = () => buildIndex(importFlowCase(flowCase));
