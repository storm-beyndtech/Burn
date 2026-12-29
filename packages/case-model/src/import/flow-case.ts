import { z } from "zod";
import type { CaseFile } from "../graph/index";
import { BridgeRecord, TransferEvent } from "../graph/types";
import {
  CHAIN_NAME,
  decimalToUnits,
  EvmAddress,
  EvmChain,
  EvmTxHash,
  Ticker,
} from "../schema/chain";
import { Text, Timestamp } from "../schema/primitives";

/**
 * A traced flow case (ADR-046): one JSON file with the addresses of a trace, each transfer between
 * them with its transaction, and what happened and what was said, in order. It becomes the case
 * files Burn already reads: a note per wallet, one transfer table, and a note per milestone and per
 * public post.
 *
 * What the file says of an address stays what the file says. A part (`Cluster wallet`) is a label,
 * and where the map stands it follows the part, not a finding. An address the file has no confirmed
 * name for says so in its own name.
 */
const Decimal = z.string().regex(/^\d+(?:\.\d+)?$/, "must be a plain decimal");

export const FlowRole = z.enum([
  "coinbase_labelled",
  "source_unlabelled",
  "cluster",
  "dex_settlement",
  "eth_destination",
  "dai_destination",
  "lookalike",
  "counterparty",
]);
export type FlowRole = z.infer<typeof FlowRole>;

/** A block, an index in it or a nonce: a whole number. */
const Ordinal = z.number().int().nonnegative();

export const FlowEvent = z.object({
  id: Text,
  chain: EvmChain,
  timestamp_utc: Timestamp,
  tx: EvmTxHash,
  from: EvmAddress,
  to: EvmAddress,
  asset: Ticker,
  /** The figure as the source shows it, and in the asset's base units when it says. */
  amount: Decimal,
  amount_units: z
    .string()
    .regex(/^(?:0|[1-9]\d*)$/, "must be whole base units")
    .nullable(),
  /**
   * What the source calls it. The kinds the case model knows (`TransferEvent`, ADR-050) are kept on
   * the transfer; any other word is the source's own and stays in the source file.
   */
  kind: Text.optional(),
  block: Ordinal.optional(),
  transaction_index: Ordinal.optional(),
  nonce: Ordinal.optional(),
  /** A failed transaction moved nothing: its sender's note lists it, and it is never a transfer. */
  status: z.enum(["success", "failed"]).optional(),
  /** What the bridge or swap service it went through recorded with it (ADR-051). */
  bridge: BridgeRecord.optional(),
});
export type FlowEvent = z.infer<typeof FlowEvent>;

export const FlowCase = z.object({
  case: z.object({
    id: Text,
    title: Text,
    scope: Text.optional(),
    amount_note: Text.optional(),
    tiers: Text.optional(),
  }),
  nodes: z.array(
    z.object({
      address: EvmAddress,
      role: FlowRole,
      /** Every part it plays, when it plays more than one. */
      roles: z.array(FlowRole).optional(),
      label: Text.nullable(),
      chains: z.array(EvmChain).min(1),
      /** The assets whose every transfer of this address the file holds, where it says so. */
      complete_ledgers: z.array(z.object({ chain: EvmChain, asset: Ticker })).optional(),
      /** What the address held, read at a time. */
      balances: z
        .array(
          z.object({
            chain: EvmChain,
            asset: Ticker,
            amount: Decimal,
            timestamp_utc: Timestamp,
          }),
        )
        .optional(),
    }),
  ),
  events: z.array(FlowEvent),
  timeline: z.array(
    z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("onchain"),
        timestamp_utc: Timestamp,
        text: Text,
        tx: EvmTxHash.optional(),
      }),
      z.object({
        kind: z.literal("public_post"),
        timestamp_utc: Timestamp,
        text: Text,
        url: z.url({ protocol: /^https$/ }).optional(),
      }),
    ]),
  ),
  caveats: z.array(Text).optional(),
});
export type FlowCase = z.infer<typeof FlowCase>;
type FlowNode = FlowCase["nodes"][number];

/** What each part is called, and which column of the case map it stands in: null for none. */
const PARTS: Record<FlowRole, { part: string; stage: number | null }> = {
  coinbase_labelled: { part: "Labelled Coinbase", stage: 0 },
  source_unlabelled: { part: "Unlabelled source", stage: 0 },
  cluster: { part: "Cluster wallet", stage: 1 },
  dex_settlement: { part: "CoW Protocol", stage: 2 },
  counterparty: { part: "Other counterparty", stage: 2 },
  eth_destination: { part: "ETH destination", stage: 3 },
  dai_destination: { part: "DAI destination", stage: 3 },
  // It only sends dust, so it stands apart from the money, under the map.
  lookalike: { part: "Lookalike", stage: null },
};

const brief = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;
const yaml = (text: string) => JSON.stringify(text);
const front = (fields: Record<string, string | number | readonly string[] | null | undefined>) =>
  [
    "---",
    ...Object.entries(fields).flatMap(([key, value]) =>
      value === null || value === undefined
        ? []
        : typeof value === "object"
          ? value.length > 0
            ? [`${key}: [${value.map(yaml).join(", ")}]`]
            : []
          : [`${key}: ${typeof value === "number" ? value : yaml(value)}`],
    ),
    "---",
    "",
  ].join("\n");

/**
 * What a wallet is called: its part or its name in the file, or its address when that is all. An
 * address the file has on several chains is a wallet on each, so those say which one they are on.
 */
function nameOf({ address, role, label, chains }: FlowNode, chain: EvmChain): string {
  const on = chains.length > 1 ? `, ${CHAIN_NAME[chain]}` : "";
  switch (role) {
    case "coinbase_labelled":
    case "cluster":
      return `${label ?? brief(address)}${on}`;
    case "dex_settlement":
      return `CoW Protocol${on}`;
    case "source_unlabelled":
      return `Unlabelled ${brief(address)}${on}`;
    case "lookalike":
      return `Lookalike ${brief(address)}${on}`;
    case "counterparty":
      return `${brief(address)}${on}`;
    default:
      return `${role === "dai_destination" ? "DAI" : "ETH"} to ${brief(address)}${on}`;
  }
}

/** The decimals of each asset, worked out from the events that state an amount both ways. */
function decimalsOf(events: readonly FlowEvent[]): Map<string, number> {
  const found = new Map<string, number>();
  for (const { id, chain, asset, amount, amount_units: units } of events) {
    if (units === null || units === "0") continue;
    const key = `${chain}:${asset}`;
    const known = found.get(key);
    const fits = (places: number) => decimalToUnits(amount, places) === BigInt(units);
    if (known !== undefined) {
      if (!fits(known)) throw new Error(`${id}: ${amount} ${asset} is not ${units} base units`);
      continue;
    }
    const places = Array.from({ length: 31 }, (_, at) => at).find(fits);
    if (places === undefined)
      throw new Error(`${id}: ${amount} ${asset} is not ${units} base units at any decimals`);
    found.set(key, places);
  }
  return found;
}

/**
 * Dust: what a lookalike address sent, and the zero-value transfers that put one in a wallet's
 * history. Money sent to a lookalike would be money, so only a zero one counts.
 */
const isDust = (event: FlowEvent, roles: ReadonlyMap<string, FlowRole>) =>
  roles.get(event.from) === "lookalike" ||
  (roles.get(event.to) === "lookalike" && /^0(?:\.0+)?$/.test(event.amount));

const TABLE = [
  "event_id",
  "chain",
  "tx_hash",
  "from_address",
  "to_address",
  "asset",
  "units",
  "decimals",
  "amount",
  "kind",
  "block_time",
];

/** What a source may add to a transfer (ADR-050, ADR-051). A column none of its events fill isn't written. */
const CONTEXT = {
  event_kind: ({ kind }: FlowEvent) => TransferEvent.safeParse(kind).data,
  block_number: ({ block }: FlowEvent) => block,
  transaction_index: ({ transaction_index: index }: FlowEvent) => index,
  nonce: ({ nonce }: FlowEvent) => nonce,
  bridge_service: ({ bridge }: FlowEvent) => bridge?.service,
  bridge_side: ({ bridge }: FlowEvent) => bridge?.side,
  bridge_id: ({ bridge }: FlowEvent) => bridge?.id,
  bridge_memo: ({ bridge }: FlowEvent) => bridge?.memo,
  other_chain: ({ bridge }: FlowEvent) => bridge?.other?.chain,
  other_tx: ({ bridge }: FlowEvent) => bridge?.other?.tx,
  other_address: ({ bridge }: FlowEvent) => bridge?.other?.address,
  other_asset: ({ bridge }: FlowEvent) => bridge?.other?.asset,
  other_amount: ({ bridge }: FlowEvent) => bridge?.other?.amount,
  other_time: ({ bridge }: FlowEvent) => bridge?.other?.time,
  other_id: ({ bridge }: FlowEvent) => bridge?.other?.id,
  other_memo: ({ bridge }: FlowEvent) => bridge?.other?.memo,
} as const;

/** A value as a table's cell: quoted when it holds what would end the cell (RFC 4180). */
const quoted = (value: string | number) =>
  /[",]/.test(`${value}`) ? `"${`${value}`.replaceAll('"', '""')}"` : value;

/** The context columns some event fills, and one event's cells under them. */
function contextOf(events: readonly FlowEvent[]) {
  const used = Object.entries(CONTEXT).filter(([, read]) =>
    events.some((event) => read(event) !== undefined),
  );
  return {
    names: used.map(([name]) => name),
    cells: (event: FlowEvent) => used.map(([, read]) => quoted(read(event) ?? "")),
  };
}

export const FLOW_TABLE = "transfers/trace.csv";

/**
 * The case's files. Throws on a file that isn't a flow case, and on one that contradicts itself: an
 * amount that isn't its base units, or a transfer between addresses the file doesn't list. Nothing
 * is mended or left out.
 */
export function importFlowCase(input: unknown): CaseFile[] {
  const flow = FlowCase.parse(input);
  const nodes = new Map(flow.nodes.map((node) => [node.address, node]));
  const roles = new Map(flow.nodes.map(({ address, role }) => [address, role]));
  const files: CaseFile[] = [];

  const caveats = flow.caveats ?? [];
  files.push({
    path: "notes/about.md",
    content: `${front({ id: flow.case.id })}# ${flow.case.title}\n\n${[
      flow.case.scope,
      flow.case.amount_note,
      flow.case.tiers,
    ]
      .filter((text) => text !== undefined)
      .join(
        "\n\n",
      )}\n${caveats.length ? `\n## Caveats\n\n${caveats.map((each) => `- ${each}`).join("\n")}\n` : ""}`,
  });

  for (const node of flow.nodes) {
    const { part, stage } = PARTS[node.role];
    const parts = [...new Set((node.roles ?? [node.role]).map((role) => PARTS[role].part))];
    for (const chain of node.chains) {
      const name = nameOf(node, chain);
      const said = node.label
        ? `The source file says: ${node.label}.`
        : "The source file has no name for it.";
      files.push({
        path: `wallets/${chain}/${node.address}.md`,
        content: `${front({
          type: "wallet",
          id: name,
          chain,
          address: node.address,
          map_part: parts.length > 1 ? parts.join(", ") : part,
          map_stage: stage,
          ledger_complete: node.complete_ledgers?.flatMap((ledger) =>
            ledger.chain === chain ? [ledger.asset] : [],
          ),
          balances: node.balances?.flatMap((balance) =>
            balance.chain === chain
              ? [`${balance.amount} ${balance.asset} at ${balance.timestamp_utc}`]
              : [],
          ),
          failed_transfers: flow.events.flatMap((event) =>
            event.status === "failed" && event.from === node.address && event.chain === chain
              ? [
                  `${event.amount} ${event.asset} to ${event.to} at ${event.timestamp_utc} in ${event.tx}${event.nonce === undefined ? "" : ` nonce ${event.nonce}`}`,
                ]
              : [],
          ),
        })}# ${name}\n\n${said}\n`,
      });
    }
  }

  const decimals = decimalsOf(flow.events);
  for (const event of flow.events)
    for (const end of [event.from, event.to])
      if (!nodes.get(end)?.chains.includes(event.chain))
        throw new Error(`${event.id}: ${end} is not one of the file's addresses on ${event.chain}`);
  const moved = flow.events.filter(({ status }) => status !== "failed");
  const context = contextOf(moved);
  const rows = moved.map((event) => {
    const places = decimals.get(`${event.chain}:${event.asset}`);
    const known = event.amount_units !== null && places !== undefined;
    return [
      event.id,
      event.chain,
      event.tx,
      event.from,
      event.to,
      event.asset,
      known ? event.amount_units : "",
      known ? places : "",
      event.amount,
      isDust(event, roles) ? "dust" : "transfer",
      event.timestamp_utc,
      ...context.cells(event),
    ].join(",");
  });
  const header = [...TABLE, ...context.names].join(",");
  files.push({ path: FLOW_TABLE, content: `${[header, ...rows].join("\n")}\n` });

  const txsAt = new Map<string, Set<string>>();
  for (const { timestamp_utc: time, tx } of moved)
    txsAt.set(time, (txsAt.get(time) ?? new Set()).add(tx));
  const count = { onchain: 0, public_post: 0 };
  for (const entry of flow.timeline) {
    const at = String(++count[entry.kind]).padStart(2, "0");
    if (entry.kind === "onchain") {
      // One that names no transaction is the only one at its second, or it stays undated.
      const [only, ...others] = txsAt.get(entry.timestamp_utc) ?? [];
      const tx = entry.tx ?? (others.length === 0 ? only : undefined);
      files.push({
        path: `observations/OBS-${at}.md`,
        content: `${front({
          type: "observation",
          id: `OBS-${at}`,
          receipts: tx && `[[${tx}]]`,
        })}# ${entry.text}\n`,
      });
      continue;
    }
    const by = /^([^:]{1,40}): /.exec(entry.text)?.[1];
    files.push({
      path: `statements/POST-${at}.md`,
      content: `${front({
        type: "statement",
        id: `POST-${at}`,
        author: by,
        timestamp: entry.timestamp_utc,
        url: entry.url,
      })}# ${entry.text}\n\nA public post. It is what its author said, not something read from a chain.\n`,
    });
  }
  return files;
}
