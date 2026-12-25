import {
  type CaseIndex,
  type Chain,
  type GraphEdge,
  type GraphEdgeOf,
  type IndexChange,
  type IndexedNode,
  nodeId,
  type Standing,
  standingOf,
} from "@burn/case-model";
import { createWhen, type When } from "./when";

/**
 * BW-06-03: the operation projection (09-visualization). Wallet, token, tx and program nodes,
 * the value that moved between wallets, and the roles wallets played in transactions, for the
 * operation map, the Sankey and the heatmap. Only funds move value, so only funds count toward
 * totals; a role is drawn between wallets but keeps the transactions it was played in (ADR-031).
 */

export type OperationEntityKind = "wallet" | "token" | "tx" | "program";

export interface OperationEntity {
  id: string;
  kind: OperationEntityKind;
  label: string;
  /** The part the case says a wallet plays, and the map column it asks for (ADR-046). */
  part?: string;
  stage?: number;
}

/** One funds edge: value moved from one wallet to another. */
export interface OperationFlow {
  id: string;
  from: string;
  to: string;
  chain: string;
  /** `SOL` or `ETH`, or a token's mint, contract or ticker. */
  asset: string;
  /** Integer base units (lamports, wei): never a float. */
  units: bigint;
  decimals: number;
  /** The transaction's node id, or null when the case names none. */
  tx: string | null;
  /** When it was first seen, in milliseconds since the epoch; null when the case has no time. */
  time: number | null;
  /** The first and last moment it can have been, when the case gives only its day (ADR-031). */
  day?: When["day"];
  /** Its tier, or reported when it names no transaction. */
  tier: Standing;
  confidence: GraphEdge["confidence"];
  /** The case says it is dust: bait, not money (ADR-046). */
  dust?: true;
}

/**
 * The part a wallet played for another wallet: it paid the fee for, or signed, a transaction in
 * which the other wallet moved value, or the case states the two co-signed. It moves nothing.
 */
export type OperationRoleKind = "payer" | "signer" | "cosigner";

export interface OperationRole {
  /** `${role}:${from}->${to}` */
  id: string;
  role: OperationRoleKind;
  from: string;
  to: string;
  /** The transactions it was played in, as tx node ids, sorted. A co-sign row may name none. */
  txs: readonly string[];
}

/** Every flow between two wallets in one asset, summed. */
export interface OperationTotal {
  /** `${from}->${to}:${asset}` */
  id: string;
  from: string;
  to: string;
  chain: string;
  asset: string;
  units: bigint;
  decimals: number;
  /** How many flows it sums. */
  flows: number;
}

export interface OperationProjection {
  entities: ReadonlyMap<string, OperationEntity>;
  flows: ReadonlyMap<string, OperationFlow>;
  roles: ReadonlyMap<string, OperationRole>;
  totals: ReadonlyMap<string, OperationTotal>;
}

export interface Changes {
  added: string[];
  changed: string[];
  removed: string[];
}

/** What one index change did to the projection, by id. */
export interface OperationDelta {
  entities: Changes;
  flows: Changes;
  roles: Changes;
  totals: Changes;
}

export interface LiveOperation {
  /** The projection now. `changed` updates it in place and keeps the same maps. */
  readonly current: OperationProjection;
  /** Follows one index change: pass each `IncrementalIndex.apply` result, as the query API takes it. */
  changed(change: IndexChange): OperationDelta;
  /** Calls `listener` after each change that touched the projection; returns the unsubscribe. */
  subscribe(listener: (projection: OperationProjection, delta: OperationDelta) => void): () => void;
}

const ENTITY_KINDS = new Set<string>(["wallet", "token", "tx", "program"]);
type RoleEdge = GraphEdgeOf<"pays-fee-for"> | GraphEdgeOf<"signs"> | GraphEdgeOf<"cosigns">;
const ROLE_EDGE_KINDS = new Set<string>(["pays-fee-for", "signs", "cosigns"]);

/** The chain a node id names: `wallet:solana:…` gives `solana`. */
const chainOf = (id: string) => (id.split(":", 2)[1] ?? "solana") as Chain;
/** Tracks which ids a change touched and whether each existed before it. */
class Touched {
  private readonly before = new Map<string, boolean>();
  /** Off for the first build, which reports no delta. */
  active = true;
  constructor(private readonly map: ReadonlyMap<string, unknown>) {}
  touch(id: string) {
    if (this.active && !this.before.has(id)) this.before.set(id, this.map.has(id));
  }
  changes(): Changes {
    const out: Changes = { added: [], changed: [], removed: [] };
    for (const [id, existed] of this.before) {
      const exists = this.map.has(id);
      if (existed && exists) out.changed.push(id);
      else if (exists) out.added.push(id);
      else if (existed) out.removed.push(id);
    }
    return out;
  }
}

export function projectOperation(index: CaseIndex): LiveOperation {
  const { graph } = index;
  const entities = new Map<string, OperationEntity>();
  const flows = new Map<string, OperationFlow>();
  const roles = new Map<string, OperationRole>();
  const totals = new Map<string, OperationTotal>();
  const current: OperationProjection = { entities, flows, roles, totals };

  // What the projection keeps beside the maps, so a removed edge can still be undone.
  const roleEdges = new Map<string, RoleEdge>();
  const flowsByTx = new Map<string, string[]>();
  const roleEdgesByTx = new Map<string, Set<string>>();
  /** Each role's contributors: a transaction (`tx:` id) or a co-sign edge, with its tx or null. */
  const contributors = new Map<string, Map<string, string | null>>();
  /** The roles each contributor added, to take them back when it is recomputed. */
  const contributed = new Map<string, Set<string>>();
  const listeners = new Set<(projection: OperationProjection, delta: OperationDelta) => void>();

  let touched = {
    entities: new Touched(entities),
    flows: new Touched(flows),
    roles: new Touched(roles),
    totals: new Touched(totals),
  };

  const addTo = (map: Map<string, Set<string>>, key: string, value: string) => {
    const set = map.get(key);
    if (set) set.add(value);
    else map.set(key, new Set([value]));
  };
  // Many legs share a transaction and a time, so each signature and time is turned into its id
  // or number once.
  const txIds = new Map<Chain, Map<string, string>>();
  const txId = (chain: Chain, signature: string) => {
    let ids = txIds.get(chain);
    if (!ids) {
      ids = new Map();
      txIds.set(chain, ids);
    }
    let id = ids.get(signature);
    if (id === undefined) {
      id = nodeId.tx(chain, signature);
      ids.set(signature, id);
    }
    return id;
  };
  const whenAt = createWhen();
  /** Totals by sender, receiver and asset, so finding a flow's total builds no key. */
  const totalsByPair = new Map<string, Map<string, Map<string, OperationTotal>>>();
  const removeFrom = (map: Map<string, Set<string>>, key: string, value: string) => {
    const set = map.get(key);
    if (!set) return;
    set.delete(value);
    if (set.size === 0) map.delete(key);
  };

  function setEntity(node: IndexedNode) {
    touched.entities.touch(node.id);
    entities.set(node.id, {
      id: node.id,
      kind: node.kind as OperationEntityKind,
      label: node.label,
      ...(node.kind === "wallet" && node.part !== undefined && { part: node.part }),
      ...(node.kind === "wallet" && node.stage !== undefined && { stage: node.stage }),
    });
  }

  function total(flow: OperationFlow, sign: 1n | -1n) {
    let to = totalsByPair.get(flow.from);
    if (!to) {
      to = new Map();
      totalsByPair.set(flow.from, to);
    }
    let assets = to.get(flow.to);
    if (!assets) {
      assets = new Map();
      to.set(flow.to, assets);
    }
    let sum = assets.get(flow.asset);
    if (!sum) {
      const id = `${flow.from}->${flow.to}:${flow.asset}`;
      sum = {
        id,
        from: flow.from,
        to: flow.to,
        chain: flow.chain,
        asset: flow.asset,
        units: 0n,
        decimals: flow.decimals,
        flows: 0,
      };
      assets.set(flow.asset, sum);
    }
    touched.totals.touch(sum.id);
    if (sign === 1n) {
      sum.units += flow.units;
      sum.flows += 1;
      if (sum.flows === 1) totals.set(sum.id, sum);
      return;
    }
    sum.units -= flow.units;
    sum.flows -= 1;
    if (sum.flows > 0) return;
    totals.delete(sum.id);
    assets.delete(flow.asset);
    if (assets.size === 0) to.delete(flow.to);
    if (to.size === 0) totalsByPair.delete(flow.from);
  }

  function addFlow(edge: GraphEdgeOf<"funds">) {
    const tx = edge.tx === null ? null : txId(edge.amount.chain, edge.tx);
    const when = whenAt(edge);
    const flow: OperationFlow = {
      id: edge.id,
      from: edge.from,
      to: edge.to,
      chain: edge.amount.chain,
      asset: edge.amount.asset,
      units: edge.amount.units,
      decimals: edge.amount.decimals,
      tx,
      time: when?.time ?? null,
      tier: standingOf(edge),
      confidence: edge.confidence,
    };
    if (when?.day) flow.day = when.day;
    if (edge.dust) flow.dust = true;
    touched.flows.touch(edge.id);
    flows.set(edge.id, flow);
    total(flow, 1n);
    if (tx) {
      const list = flowsByTx.get(tx);
      if (list) list.push(edge.id);
      else flowsByTx.set(tx, [edge.id]);
    }
    return tx;
  }

  function removeFlow(id: string) {
    const flow = flows.get(id);
    if (!flow) return null;
    touched.flows.touch(id);
    flows.delete(id);
    total(flow, -1n);
    const list = flow.tx ? flowsByTx.get(flow.tx) : undefined;
    if (flow.tx && list) {
      const at = list.indexOf(id);
      if (at >= 0) list.splice(at, 1);
      if (list.length === 0) flowsByTx.delete(flow.tx);
    }
    return flow.tx;
  }

  const roleTx = (edge: RoleEdge) =>
    edge.kind === "cosigns"
      ? edge.tx === null
        ? null
        : nodeId.tx(chainOf(edge.from), edge.tx)
      : edge.to;

  /** Roles whose contributors changed in this update; `finish` rebuilds each once. */
  const unsettled = new Map<string, { role: OperationRoleKind; from: string; to: string }>();

  function contribute(
    role: OperationRoleKind,
    from: string,
    to: string,
    by: string,
    tx: string | null,
  ) {
    const id = `${role}:${from}->${to}`;
    touched.roles.touch(id);
    unsettled.set(id, { role, from, to });
    const by_ = contributors.get(id) ?? new Map<string, string | null>();
    contributors.set(id, by_);
    by_.set(by, tx);
    addTo(contributed, by, id);
  }

  /** Takes back every role a contributor added. */
  function withdraw(by: string) {
    for (const id of contributed.get(by) ?? []) {
      touched.roles.touch(id);
      const role = roles.get(id) ?? unsettled.get(id);
      if (role) unsettled.set(id, { role: role.role, from: role.from, to: role.to });
      const by_ = contributors.get(id);
      by_?.delete(by);
      if (by_?.size === 0) contributors.delete(id);
    }
    contributed.delete(by);
  }

  /** Rebuilds each role whose contributors changed: its transactions, or its removal. */
  function settleRoles() {
    for (const [id, { role, from, to }] of unsettled) {
      const by_ = contributors.get(id);
      if (!by_) {
        roles.delete(id);
        continue;
      }
      const txs = new Set<string>();
      for (const tx of by_.values()) if (tx !== null) txs.add(tx);
      roles.set(id, { id, role, from, to, txs: [...txs].sort() });
    }
    unsettled.clear();
  }

  /** A transaction's payer and signer roles: toward each wallet whose value moved in it. */
  function settleTx(tx: string) {
    withdraw(tx);
    const sources = new Set<string>();
    for (const id of flowsByTx.get(tx) ?? []) {
      const flow = flows.get(id);
      if (flow) sources.add(flow.from);
    }
    for (const id of roleEdgesByTx.get(tx) ?? []) {
      const edge = roleEdges.get(id);
      if (!edge || edge.kind === "cosigns") continue;
      const role = edge.kind === "pays-fee-for" ? "payer" : "signer";
      for (const source of sources) {
        if (source !== edge.from) contribute(role, edge.from, source, tx, tx);
      }
    }
  }

  function addRoleEdge(edge: RoleEdge) {
    roleEdges.set(edge.id, edge);
    const tx = roleTx(edge);
    if (edge.kind === "cosigns") {
      contribute("cosigner", edge.from, edge.to, `edge:${edge.id}`, tx);
      return null;
    }
    if (tx) addTo(roleEdgesByTx, tx, edge.id);
    return tx;
  }

  function removeRoleEdge(id: string) {
    const edge = roleEdges.get(id);
    if (!edge) return null;
    roleEdges.delete(id);
    if (edge.kind === "cosigns") {
      withdraw(`edge:${id}`);
      return null;
    }
    const tx = roleTx(edge);
    if (tx) removeFrom(roleEdgesByTx, tx, id);
    return tx;
  }

  /** Reads one edge into the projection; returns the transaction it touches. */
  function readEdge(edge: GraphEdge): string | null {
    if (edge.kind === "funds") return addFlow(edge);
    if (ROLE_EDGE_KINDS.has(edge.kind)) return addRoleEdge(edge as RoleEdge);
    return null;
  }

  function finish(): OperationDelta {
    settleRoles();
    const delta = {
      entities: touched.entities.changes(),
      flows: touched.flows.changes(),
      roles: touched.roles.changes(),
      totals: touched.totals.changes(),
    };
    touched = {
      entities: new Touched(entities),
      flows: new Touched(flows),
      roles: new Touched(roles),
      totals: new Touched(totals),
    };
    return delta;
  }

  // The first build: every node and edge, then each transaction's roles once.
  for (const each of Object.values(touched)) each.active = false;
  graph.forEachNode((_, node) => {
    if (ENTITY_KINDS.has(node.kind)) setEntity(node);
  });
  graph.forEachEdge((_, edge) => {
    readEdge(edge);
  });
  for (const tx of roleEdgesByTx.keys()) settleTx(tx);
  finish();

  return {
    current,
    changed(change) {
      for (const id of [...change.nodes.added, ...change.nodes.changed, ...change.nodes.removed]) {
        const node = graph.hasNode(id) ? graph.getNodeAttributes(id) : undefined;
        if (node && ENTITY_KINDS.has(node.kind)) setEntity(node);
        else if (entities.has(id)) {
          touched.entities.touch(id);
          entities.delete(id);
        }
      }
      const affected = new Set<string>();
      for (const id of [...change.edges.added, ...change.edges.changed, ...change.edges.removed]) {
        const before = removeFlow(id) ?? removeRoleEdge(id);
        if (before) affected.add(before);
        const after = graph.hasEdge(id) ? readEdge(graph.getEdgeAttributes(id)) : null;
        if (after) affected.add(after);
      }
      for (const tx of affected) settleTx(tx);
      const delta = finish();
      const any = Object.values(delta).some(
        (changes) => changes.added.length + changes.changed.length + changes.removed.length > 0,
      );
      if (any) for (const listener of [...listeners]) listener(current, delta);
      return delta;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
