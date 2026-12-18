// biome-ignore-all lint/style/noNonNullAssertion: ported unchanged from the replay (ADR-027, BW-04-03; docs/intake/preview-evidence-contract.md), with the assertions the strict compiler options need.
// biome-ignore-all lint/suspicious/useIterableCallbackReturn: ported unchanged from the replay (ADR-027, BW-04-03; docs/intake/preview-evidence-contract.md).
import type { CaseEntity, EvidenceLevel, InvestigationCase } from "./case-model";

/**
 * Client-safe lens over a case. This goes to the browser on a public route, so it carries short
 * addresses and structure only: no signatures, amounts, observation bodies or do-not-publish threads.
 */
export interface MapNode {
  id: string;
  x: number;
  y: number;
  kind: CaseEntity<"market-operator">["kind"];
  label?: string;
  short: string;
  name: string;
  lane: "funding" | "buyers" | "exit" | "payouts" | "cashout";
  mesh?: string;
  rank?: number;
  /** Cash-out destinations: how many of the operation's wallets (fleet termini, deployer) sent here. */
  reach?: number;
  /** Fleet termini and the deployer: destinations they sent to, and how many of those others share. */
  cashout?: { destinations: number; shared: number };
  /** Exit-map tag for a destination, e.g. SERVICE. */
  tag?: string;
  /** When the node first appears on the case clock. */
  t: number;
}

export interface MapEdge {
  id: string;
  from: string;
  to: string;
  d: string;
  kind: string;
  level: EvidenceLevel;
  lane: MapNode["lane"];
  slot?: number;
  /** Position on the case clock, 0..1. */
  t: number;
  /** No slot or block time on record; revealed just before the exit, never drawn as a dated move. */
  undated?: boolean;
}

/** An elastic clock: bursts get room, long waits fold into marked breaks. */
export interface CaseClock {
  start: number;
  beats: { t: number; s: number }[];
  breaks: { from: number; to: number; label: string }[];
  density: number[];
}

export interface FocusItem {
  id: string;
  title: string;
  meta: string;
  detail: string[];
  lit: string[];
  level?: EvidenceLevel;
  tone?: "open" | "closed" | "weakened";
}

export interface WorkstationView {
  id: string;
  title: string;
  question: string;
  standing: string;
  commit: string;
  counts: { entities: number; relations: number };
  nodes: MapNode[];
  edges: MapEdge[];
  bounds: { x: number; y: number; w: number; h: number };
  clock: CaseClock;
  hypotheses: FocusItem[];
  threads: FocusItem[];
  corrections: FocusItem[];
  disputes: FocusItem[];
  events: (FocusItem & { time: string; t: number })[];
}

const COLUMN = 150;
const short = (address: string) => `${address.slice(0, 6)}..`;

// The KYLIE workstation is a market-operator lens: its lanes are funding, buyers and exit.
export function buildWorkstationView(
  record: InvestigationCase<"market-operator">,
): WorkstationView {
  const byId = new Map(record.entities.map((entity) => [entity.id, entity]));
  const of = (kind: CaseEntity<"market-operator">["kind"]) =>
    record.entities.filter((entity) => entity.kind === kind);
  const origin = of("origin")[0]!;
  const deployer = of("deployer")[0]!;
  const hub = of("exit-hub")[0]!;
  const wallets = of("exit-wallet");
  const termini = of("terminus");

  const funding = record.relations.filter((relation) => relation.scope === "internal");
  const leaving = record.relations.filter((relation) => relation.scope === "leaving");
  const buyers = record.relations.filter((relation) => relation.scope === "buyer-structure");
  const intoHub = record.relations.filter(
    (relation) => relation.to === hub.id && byId.get(relation.from)?.kind === "terminus",
  );

  // Funding columns: longest path from the origin, so the mesh reads left to right.
  const depth = new Map([[origin.id, 0]]);
  for (let pass = 0; pass < 14; pass++) {
    for (const edge of funding) {
      const from = depth.get(edge.from);
      if (from !== undefined && from + 1 > (depth.get(edge.to) ?? -1)) depth.set(edge.to, from + 1);
    }
  }

  // Buyer columns: twenty parallel chains, one row each.
  const next = new Map(buyers.map((edge) => [edge.from, edge.to]));
  const rows = new Map<string, { row: number; column: number }>();
  leaving.forEach((edge, row) => {
    for (let at: string | undefined = edge.to, column = 1; at; at = next.get(at), column++)
      rows.set(at, { row, column });
  });

  const fundingDepth = Math.max(...depth.values());
  const buyerDepth = Math.max(...[...rows.values()].map((item) => item.column));
  const last = Math.max(fundingDepth, buyerDepth);

  const nodes = new Map<string, MapNode>();
  const add = (
    entity: CaseEntity<"market-operator">,
    x: number,
    y: number,
    lane: MapNode["lane"],
    label?: string,
  ) => {
    nodes.set(entity.id, {
      id: entity.id,
      x,
      y,
      kind: entity.kind,
      lane,
      short: short(entity.address),
      name: entity.vaultId ?? entity.label,
      t: 0,
      ...(label ? { label } : {}),
      ...(entity.mesh ? { mesh: `${entity.mesh.layer} / ring ${entity.mesh.ring}` } : {}),
      ...(entity.top300 ? { rank: entity.top300.rank } : {}),
    });
  };

  const columns = new Map<number, string[]>();
  for (const [id, column] of depth)
    if (id !== origin.id) columns.set(column, [...(columns.get(column) ?? []), id]);
  // Row order: each wallet sits near the wallets it moves funds with (barycentre sweeps, down then
  // up), so the mesh reads as strands instead of a tangle. Mesh ring breaks ties.
  const ring = (id: string) => byId.get(id)?.mesh?.ring ?? 0;
  const parentsOf = new Map<string, string[]>();
  const childrenOf = new Map<string, string[]>();
  for (const edge of funding) {
    parentsOf.set(edge.to, [...(parentsOf.get(edge.to) ?? []), edge.from]);
    childrenOf.set(edge.from, [...(childrenOf.get(edge.from) ?? []), edge.to]);
  }
  const order = [...columns.keys()].sort((a, b) => a - b);
  const position = new Map<string, number>([[origin.id, 0]]);
  const settle = (ids: string[]) =>
    ids.forEach((id, row) => position.set(id, row - (ids.length - 1) / 2));
  for (const column of order) settle(columns.get(column)!.sort((a, b) => ring(a) - ring(b)));
  const sweep = (column: number, neighbours: Map<string, string[]>) => {
    const ids = columns.get(column)!;
    const centre = new Map(
      ids.map((id) => {
        const near = (neighbours.get(id) ?? []).filter((other) => position.has(other));
        return [
          id,
          near.length
            ? near.reduce((sum, other) => sum + position.get(other)!, 0) / near.length
            : position.get(id)!,
        ];
      }),
    );
    settle(ids.sort((a, b) => centre.get(a)! - centre.get(b)! || ring(a) - ring(b)));
  };
  for (let pass = 0; pass < 6; pass++) {
    for (const column of order) sweep(column, parentsOf);
    for (const column of [...order].reverse()) sweep(column, childrenOf);
  }
  for (const column of order) sweep(column, parentsOf);
  // Then local swaps: trade neighbours in a column while that untangles their links to other columns.
  const links = new Map<string, string[]>();
  for (const edge of funding) {
    links.set(edge.from, [...(links.get(edge.from) ?? []), edge.to]);
    links.set(edge.to, [...(links.get(edge.to) ?? []), edge.from]);
  }
  const tangle = (upper: string, lower: string) => {
    let count = 0;
    for (const a of links.get(upper) ?? [])
      for (const b of links.get(lower) ?? []) {
        const pa = position.get(a);
        const pb = position.get(b);
        if (pa !== undefined && pb !== undefined && depth.get(a) === depth.get(b) && pa > pb)
          count++;
      }
    return count;
  };
  for (let pass = 0, improved = true; pass < 20 && improved; pass++) {
    improved = false;
    for (const column of order) {
      const ids = columns.get(column)!;
      for (let row = 0; row + 1 < ids.length; row++) {
        if (tangle(ids[row]!, ids[row + 1]!) > tangle(ids[row + 1]!, ids[row]!)) {
          [ids[row], ids[row + 1]] = [ids[row + 1]!, ids[row]!];
          settle(ids);
          improved = true;
        }
      }
    }
  }
  for (const [column, ids] of columns) {
    ids.forEach((id, row) => {
      const entity = byId.get(id);
      if (entity)
        add(
          entity,
          (column / fundingDepth) * last * COLUMN,
          -290 + (row - (ids.length - 1) / 2) * 19,
          "funding",
          entity.kind === "deployer" ? "Deployer" : undefined,
        );
    });
  }
  add(origin, 0, -20, "funding", "Origin");
  for (const [id, { row, column }] of rows) {
    const entity = byId.get(id);
    if (entity) add(entity, column * COLUMN, 250 + (row - 9.5) * 20, "buyers");
  }
  const hubX = (last + 1.4) * COLUMN;
  add(hub, hubX, 250, "exit", "Exit hub");
  wallets.forEach((wallet, index) =>
    add(wallet, hubX + COLUMN * 1.1, 250 + (index - 2.5) * 34, "exit", wallet.label),
  );

  // Payouts: the deployer's own outbound transfers, and the transfers those counterparties sent back.
  // One fan beside the deployer, the astra cluster first (thread T-2), then exit-map destinations,
  // then unclassified counterparties, each block in order of first contact.
  const payouts = record.relations.filter(
    (relation) => relation.scope === "deployer-outbound" && relation.from === deployer.id,
  );
  const returns = record.relations.filter(
    (relation) => relation.scope === "other" && relation.to === deployer.id,
  );
  const firstContact = new Map<string, number>();
  for (const item of [...payouts, ...returns]) {
    const counterparty = item.from === deployer.id ? item.to : item.from;
    firstContact.set(
      counterparty,
      Math.min(firstContact.get(counterparty) ?? Infinity, item.slot ?? Infinity),
    );
  }
  const block = (entity: CaseEntity) =>
    /^astra/i.test(entity.label ?? "") ? 0 : entity.kind === "destination" ? 1 : 2;
  const counterparties = [...firstContact.keys()]
    .flatMap((id) => {
      const entity = byId.get(id);
      return entity ? [entity] : [];
    })
    .sort(
      (a, b) =>
        block(a) - block(b) || (firstContact.get(a.id) ?? 0) - (firstContact.get(b.id) ?? 0),
    );
  const deployerNode = nodes.get(deployer.id)!;
  let offset = 0;
  const placed = counterparties.map((entity, index) => {
    if (index && block(entity) !== block(counterparties[index - 1]!)) offset += 14; // a breath between blocks
    return { entity, y: index * 17 + offset };
  });
  const fanHeight = placed.length ? placed[placed.length - 1]!.y : 0;
  for (const { entity, y } of placed)
    add(entity, deployerNode.x + COLUMN * 1.3, deployerNode.y - fanHeight / 2 + y, "payouts");

  // Cash-out: where the fleet termini and the deployer sent funds (exit map, undated). Only
  // destinations reached by two or more of these wallets are drawn; the rest are counted on each
  // sender. A destination already placed as a payout counterparty keeps its place.
  const cash = record.relations.filter(
    (relation) =>
      relation.scope === "exit-trace" &&
      (relation.from === deployer.id || byId.get(relation.from)?.kind === "terminus"),
  );
  const sendersOf = new Map<string, Set<string>>();
  for (const item of cash)
    sendersOf.set(item.to, (sendersOf.get(item.to) ?? new Set()).add(item.from));
  const shared = [...sendersOf]
    .filter(([, senders]) => senders.size >= 2)
    .sort(
      (a, b) =>
        b[1].size - a[1].size ||
        (byId.get(a[0])?.label ?? "").localeCompare(byId.get(b[0])?.label ?? ""),
    );
  // Each new destination sits level with the average of its senders, so the fan crosses itself least.
  const level = (senders: Set<string>) => {
    const ys = [...senders].flatMap((id) => nodes.get(id)?.y ?? []);
    return ys.reduce((a, b) => a + b, 0) / (ys.length || 1);
  };
  const fresh = shared
    .filter(([id]) => !nodes.has(id))
    .sort((a, b) => level(a[1]) - level(b[1]) || b[1].size - a[1].size);
  fresh.forEach(([id], index) => {
    const entity = byId.get(id);
    if (entity)
      add(entity, hubX + COLUMN * 2.4, 250 + (index - (fresh.length - 1) / 2) * 14, "cashout");
  });
  for (const [id, senders] of shared) {
    const node = nodes.get(id);
    const entity = byId.get(id);
    if (node)
      Object.assign(node, {
        reach: senders.size,
        ...(entity?.destinationKind ? { tag: entity.destinationKind } : {}),
      });
  }
  const sharedIds = new Set(shared.map(([id]) => id));
  for (const sender of new Set(cash.map((item) => item.from))) {
    const node = nodes.get(sender);
    if (!node) continue;
    const destinations = new Set(
      cash.filter((item) => item.from === sender).map((item) => item.to),
    );
    node.cashout = {
      destinations: destinations.size,
      shared: [...destinations].filter((id) => sharedIds.has(id)).length,
    };
  }

  const curve = (from: MapNode, to: MapNode) => {
    const middle = (from.x + to.x) / 2;
    return `M${from.x} ${from.y}C${middle} ${from.y} ${middle} ${to.y} ${to.x} ${to.y}`;
  };
  // Seconds for every dated move: block time when recorded, else the nearest anchored slot at 0.4 s a slot.
  const anchors = record.relations.flatMap((item) =>
    item.slot && item.blockTime ? [{ slot: item.slot, time: item.blockTime }] : [],
  );
  const secondsOf = (slot?: number, blockTime?: number) => {
    if (blockTime) return blockTime;
    if (!slot || !anchors.length) return undefined;
    const near = anchors.reduce((best, item) =>
      Math.abs(item.slot - slot) < Math.abs(best.slot - slot) ? item : best,
    );
    return near.time + (slot - near.slot) * 0.4;
  };

  const edges: (MapEdge & { seconds?: number | undefined })[] = [];
  const edge = (
    id: string,
    fromId: string,
    toId: string,
    kind: string,
    level: EvidenceLevel,
    slot?: number,
    blockTime?: number,
  ) => {
    const from = nodes.get(fromId);
    const to = nodes.get(toId);
    if (from && to)
      edges.push({
        id,
        from: fromId,
        to: toId,
        d: curve(from, to),
        kind,
        level,
        lane: to.lane,
        t: 0,
        seconds: secondsOf(slot, blockTime),
        ...(slot ? { slot } : {}),
      });
  };
  for (const item of [...funding, ...leaving, ...buyers, ...intoHub])
    edge(item.id, item.from, item.to, item.kind, item.level, item.slot, item.blockTime);
  wallets.forEach((wallet, index) => edge(`h:${index}`, hub.id, wallet.id, "funded", "observed")); // OBS-009
  for (const item of [...payouts, ...returns]) {
    edge(item.id, item.from, item.to, item.kind, item.level, item.slot, item.blockTime);
    edges[edges.length - 1]!.lane = "payouts"; // returns land on the deployer but belong to this layer
  }
  for (const item of cash) {
    if (!sharedIds.has(item.to)) continue;
    const before = edges.length;
    edge(item.id, item.from, item.to, item.kind, item.level);
    if (edges.length > before) edges[edges.length - 1]!.lane = "cashout";
  }

  // The elastic clock. Each step between distinct moments gets log(1 + gap) of room, so a one-second
  // burst still breathes and a three-day wait folds into one marked break.
  const eventSeconds = record.events.map((event) => Date.parse(event.time) / 1000);
  const moments = [
    ...new Set([
      ...edges.flatMap((item) => (item.seconds === undefined ? [] : [Math.round(item.seconds)])),
      ...eventSeconds.map(Math.round),
    ]),
  ].sort((a, b) => a - b);
  const startSeconds = moments[0];
  const room = [0];
  for (let index = 1; index < moments.length; index++)
    room.push(room[index - 1]! + Math.log1p(moments[index]! - moments[index - 1]!));
  const lead = 0.6; // a breath before the first move
  const total = room[room.length - 1]! + lead * 2;
  const beats = moments.map((seconds, index) => ({
    t: (room[index]! + lead) / total,
    s: seconds - startSeconds!,
  }));
  const at = (seconds: number) => {
    const rounded = Math.round(seconds);
    const index = moments.findIndex((item) => item >= rounded);
    return index < 0 ? 1 : beats[index]!.t;
  };
  const span = (seconds: number) => {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.round((seconds % 3600) / 60);
    return days ? `${days}d ${hours}h` : hours ? `${hours}h ${minutes}m` : `${minutes}m`;
  };
  const breaks = beats.slice(1).flatMap((beat, index) => {
    const gap = beat.s - beats[index]!.s;
    return gap > 1800 ? [{ from: beats[index]!.t, to: beat.t, label: span(gap) }] : [];
  });

  // Undated moves have no time on record. They are revealed just before the exit event, so the
  // replay never implies when they happened.
  const exitT = at(eventSeconds[eventSeconds.length - 1]!);
  for (const item of edges) {
    if (item.seconds !== undefined) item.t = at(item.seconds);
    else {
      item.t = exitT - 0.025;
      item.undated = true;
    }
  }
  for (const node of nodes.values()) node.t = node.kind === "origin" ? 0 : 1;
  for (const item of edges) {
    const to = nodes.get(item.to);
    if (to && item.t < to.t) to.t = item.t;
  }
  // A counterparty that only ever sends appears with its first transfer out.
  const received = new Set(edges.map((item) => item.to));
  for (const item of edges) {
    const from = nodes.get(item.from);
    if (from && !received.has(from.id) && from.kind !== "origin" && item.t < from.t)
      from.t = item.t;
  }

  const bins = 72;
  const density = new Array<number>(bins).fill(0);
  for (const item of edges)
    if (!item.undated) density[Math.min(bins - 1, Math.floor(item.t * bins))]!++;
  const peak = Math.max(...density);
  const clock: CaseClock = {
    start: startSeconds!,
    beats,
    breaks,
    density: density.map((value) => Math.round((value / peak) * 100) / 100),
  };

  const all = [...nodes.values()];
  const inLane = (lane: MapNode["lane"]) =>
    all.filter((node) => node.lane === lane).map((node) => node.id);
  const top300 = termini.filter((terminus) => terminus.top300).map((terminus) => terminus.id);
  const everyTerminus = termini.map((terminus) => terminus.id);
  const relays = all.filter((node) => node.kind === "relay").map((node) => node.id);
  const exitSet = [hub.id, ...wallets.map((wallet) => wallet.id)];
  const present = (ids: string[]) => ids.filter((id) => nodes.has(id));

  const hypothesisLit: Record<string, string[]> = {
    "HYP-001": inLane("funding"),
    "HYP-002": [origin.id, ...inLane("buyers")],
    "HYP-003": [deployer.id, ...top300],
  };
  const hypotheses = record.hypotheses.map<FocusItem>((hypothesis) => ({
    id: hypothesis.id,
    title: hypothesis.title,
    meta: hypothesis.status,
    tone: hypothesis.status,
    lit: hypothesisLit[hypothesis.id] ?? [],
    detail: [
      ...hypothesis.links.map(
        (link) =>
          `${link.effect}: ${record.observations.find((item) => item.id === link.observationId)?.title}`,
      ),
      ...hypothesis.wouldStrengthen.map((item) => `would strengthen: ${item}`),
      ...hypothesis.wouldWeaken.map((item) => `would weaken: ${item}`),
    ],
  }));
  // T-2 asks about "the astra cluster": the counterparties whose addresses begin "astra". The vault
  // ties the thread to the hub and 6kiZan only, so the cluster is added here, and the deployer as the
  // wallet that paid it.
  const astra = counterparties
    .filter((entity) => /^astra/i.test(entity.label ?? ""))
    .map((entity) => entity.id);
  const threadLit: Record<string, string[]> = { "T-2": [deployer.id, ...astra] };
  const threads = record.threads
    .filter((thread) => !thread.doNotPublish)
    .map<FocusItem>((thread) => ({
      id: thread.id,
      title: thread.question,
      meta: `Priority ${thread.priority}`,
      tone: "open",
      detail: [thread.nextStep],
      lit: present([...new Set([...thread.entityIds, ...(threadLit[thread.id] ?? [])])]),
    }));
  const correctionLit: Record<string, string[]> = {
    "C-1": relays,
    "C-2": [deployer.id, ...relays.slice(-10)],
    "C-3": [origin.id, ...inLane("buyers")],
    "C-4": [],
  };
  const corrections = record.corrections.map<FocusItem>((item) => ({
    id: item.id,
    title: item.replacedBy,
    meta: item.date,
    detail: [`Believed: ${item.believed}`, `Changed by ${item.observationId}`],
    lit: correctionLit[item.id] ?? [],
  }));
  const disputeLit: Record<string, string[]> = {
    "D-1": exitSet,
    "D-2": [origin.id, ...inLane("buyers")],
    "D-3": everyTerminus,
    "D-4": inLane("buyers"),
  };
  const disputes = record.disputes.map<FocusItem>((item) => ({
    id: item.id,
    title: item.subject,
    meta: item.resolved ? "ruled" : "unresolved",
    tone: item.resolved ? "closed" : "open",
    detail: [...item.positions, ...(item.ruling ? [`Ruling: ${item.ruling}`] : []), item.treatment],
    lit: disputeLit[item.id] ?? [],
  }));

  const eventLit: Record<string, string[]> = { "E-4": top300 };
  const events = record.events.map((event, index) => ({
    id: event.id,
    title: event.title,
    meta: event.time.slice(11, 19),
    level: event.level,
    detail: event.observationIds.map(
      (id) => record.observations.find((item) => item.id === id)?.title ?? id,
    ),
    lit: eventLit[event.id] ?? present(event.entityIds),
    time: event.time,
    t: at(eventSeconds[index]!),
  }));

  const xs = all.map((node) => node.x);
  const ys = all.map((node) => node.y);
  const pad = 90;

  // Addresses are entity ids internally; the browser only ever sees opaque ids.
  const alias = new Map(all.map((node, index) => [node.id, `n${index}`]));
  const opaque = (id: string) => alias.get(id) ?? "";
  const mask = <T extends FocusItem>(items: T[]): T[] =>
    items.map((item) => ({ ...item, lit: item.lit.map(opaque).filter(Boolean) }));

  return {
    id: record.id,
    title: record.title,
    question: record.question,
    standing: record.standing,
    commit: record.builtFrom.commit.slice(0, 7),
    counts: { entities: record.entities.length, relations: record.relations.length },
    nodes: all.map((node) => ({ ...node, id: opaque(node.id) })),
    edges: edges.map(({ seconds: _seconds, ...item }, index) => ({
      ...item,
      id: `e${index}`,
      from: opaque(item.from),
      to: opaque(item.to),
    })),
    bounds: {
      x: Math.min(...xs) - pad,
      y: Math.min(...ys) - pad,
      w: Math.max(...xs) - Math.min(...xs) + pad * 2,
      h: Math.max(...ys) - Math.min(...ys) + pad * 2,
    },
    clock,
    hypotheses: mask(hypotheses),
    threads: mask(threads),
    corrections: mask(corrections),
    disputes: mask(disputes),
    events: mask(events),
  };
}
