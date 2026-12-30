import { mentionLines, parseClaimBlocks, parseWikilinks } from "../../links/parse";
import {
  addressFits,
  chainKey,
  decimalToUnits,
  readChain,
  SolanaAddress,
  SolanaSignature,
} from "../../schema/chain";
import { HypothesisStatus } from "../../schema/hypothesis";
import { Confidence, ConfidenceWord, type StatedConfidence, Tier } from "../../schema/primitives";
import {
  type EdgeKind,
  FailedTransfer,
  type GraphEdge,
  nodeId,
  ObservationStatus,
  StatedBalance,
} from "../types";
import { at, type Extraction, emptyExtraction, shorten } from "./extraction";
import { type FrontmatterField, type FrontmatterItem, parseFrontmatter, text } from "./frontmatter";
import { seenOf } from "./transfers";

/**
 * Fields with a meaning of their own. Any other field's `[[links]]` are wikilinks from the note,
 * and its plain text can mention things (ADR-031).
 */
const OWN_FIELDS = new Set([
  "id",
  "type",
  "tier",
  "evidence_state",
  "status",
  "confidence",
  "address",
  "public_label",
  "aliases",
  "supports",
  "contradicts",
  "derived_from",
  "signature",
  "from_wallet",
  "to_wallet",
  "fee_payer",
  "signers",
  "asset",
  "amount",
  "amount_lamports",
  "amount_lamports_verified",
  "amount_sol_verified",
  "amount_total",
  "amount_observed",
  "timestamp",
  "receipts",
  "ledger_complete",
  "balances",
  "failed_transfers",
]);

/** `evidence_state` as real vaults write it, read as a tier (ADR-031). */
const EVIDENCE_STATES: Record<string, Tier> = {
  observed: "observed",
  "cross-verified": "observed",
  derived: "derived",
  hypothesis: "hypothesis",
};

/** `tier`, else `evidence_state`. */
function tierOf(fields: Map<string, FrontmatterField>): Tier | undefined {
  const tier = Tier.safeParse(text(fields.get("tier")));
  if (tier.success) return tier.data;
  return EVIDENCE_STATES[text(fields.get("evidence_state")) ?? ""];
}

/** A number from 0 to 1 or one of the words, as stated; null when the field is absent or neither. */
function confidenceOf(field: FrontmatterField | undefined): StatedConfidence | null {
  if (!field) return null;
  if (typeof field.value === "number")
    return Confidence.safeParse(field.value).success ? field.value : null;
  const word = ConfidenceWord.safeParse(text(field));
  return word.success ? word.data : null;
}

/** What a link or list item names: the target of `[[WAL-001|label]]`, else the text as written. */
const targetOf = (value: string) => parseWikilinks(value)[0]?.target ?? value.trim();

type EdgeMaker = (
  kind: EdgeKind,
  from: string,
  to: string,
  source: { line: number; column: number },
  tier?: Tier,
  confidence?: StatedConfidence,
) => void;

/**
 * A Markdown note: the note itself; its wikilinks, in the body and in frontmatter; its claim blocks
 * with what they cite; the `receipts` it rests on; a wallet when its frontmatter names an `address`, on the `chain` it names;
 * what someone said in public when it says `type: statement` (ADR-046); a record when it says
 * `type: observation` (always observed) or `type: hypothesis` with an `id`, with its supports and
 * contradicts links; and a transaction with its transfer and signers when it says
 * `type: transaction`. Its names and plain text go to the index, which finds mentions once every
 * name in the case is known.
 */
export function extractNote(path: string, content: string): Extraction {
  const out = emptyExtraction();
  const { fields, bodyLine } = parseFrontmatter(content);
  const body = content
    .split("\n")
    .slice(bodyLine - 1)
    .join("\n");
  const heading = /^#\s+(.+)$/m.exec(body)?.[1]?.trim();
  const stem = path.replace(/^.*\//, "").replace(/\.md$/i, "");
  const note = nodeId.note(path);
  const recordId = text(fields.get("id"));
  const type = text(fields.get("type"));
  out.nodes.push({
    id: note,
    kind: "note",
    label: (type === "statement" ? heading : undefined) ?? recordId ?? heading ?? stem,
    path,
    ...(type === "statement" && {
      statement: {
        time: seenOf(text(fields.get("timestamp"))).firstSeen,
        by: text(fields.get("author")) ?? null,
      },
    }),
    source: at(path, 1),
  });
  const names = [
    recordId,
    text(fields.get("public_label")),
    ...(fields.get("aliases")?.entries.map((entry) => entry.value) ?? []),
    heading,
  ].filter((name): name is string => !!name);
  out.names = [...new Set(names.map(chainKey))];
  const spans: NonNullable<Extraction["text"]> = [];
  out.text = spans;

  const edge: EdgeMaker = (kind, from, to, source, tier = "observed", confidence = 1) => {
    out.edges.push({
      id: `${kind}:${path}:${source.line}:${source.column}:${from}->${to}`,
      kind,
      from,
      to,
      confidence,
      tier,
      firstSeen: null,
      lastSeen: null,
      source: at(path, source.line, source.column),
    } as GraphEdge);
  };

  // Claim blocks first: links inside a claim are what it cites, not plain links.
  const claims = parseClaimBlocks(body, bodyLine);
  const claimLinks = new Set<string>();
  for (const claim of claims) {
    const id = nodeId.claim(path, claim.blockId ?? `L${claim.line}`);
    out.nodes.push({
      id,
      kind: "claim",
      label: claim.text || id,
      tier: claim.tier,
      confidence: claim.confidence,
      source: at(path, claim.line, claim.column),
    });
    edge("wikilink", note, id, claim);
    for (const link of claim.links) {
      claimLinks.add(`${link.line}:${link.column}`);
      edge("cites", id, nodeId.unresolved(link.target), link, claim.tier, claim.confidence);
    }
  }
  for (const link of parseWikilinks(body, bodyLine)) {
    if (!claimLinks.has(`${link.line}:${link.column}`))
      edge("wikilink", note, nodeId.unresolved(link.target), link);
  }
  // `receipts` is what the note as a whole rests on (ADR-046), as a claim's links are for the claim.
  for (const entry of fields.get("receipts")?.entries ?? [])
    edge("cites", note, nodeId.unresolved(targetOf(entry.value)), entry);
  for (const { line, text: words } of mentionLines(body, bodyLine)) {
    if (words.trim()) spans.push({ line, column: 1, text: words });
  }

  // Fields without a meaning of their own: their links are links, their text can mention things.
  for (const [name, field] of fields) {
    if (OWN_FIELDS.has(name)) continue;
    for (const entry of field.entries) {
      const links = parseWikilinks(entry.value);
      for (const link of links) edge("wikilink", note, nodeId.unresolved(link.target), entry);
      const words = links.length
        ? mentionLines(entry.value)
            .map((line) => line.text)
            .join(" ")
        : entry.value;
      if (words.trim()) spans.push({ line: entry.line, column: entry.column, text: words });
    }
  }

  // A wallet named by the note.
  const address = fields.get("address");
  const addressText = text(address);
  if (address && addressText !== undefined) {
    const key = chainKey(addressText);
    // Only a 0x address needs its chain named: the same one can be on several.
    const named = readChain(text(fields.get("chain")) ?? "");
    const chain = key.startsWith("0x") && named ? named : "solana";
    if (addressFits(chain, key)) {
      const wallet = nodeId.wallet(chain, key);
      const part = text(fields.get("map_part"));
      const stage = Number(fields.get("map_stage")?.value ?? Number.NaN);
      const ledgers = fields.get("ledger_complete")?.entries.map((entry) => entry.value) ?? [];
      const balances = (fields.get("balances")?.entries ?? []).flatMap((entry) => {
        const [, amount, asset, time] = /^(\S+) (\S+) at (\S+)$/.exec(entry.value) ?? [];
        const stated = StatedBalance.safeParse({ asset: chainKey(asset ?? ""), amount, time });
        if (stated.success) return [stated.data];
        out.problems.push({
          source: at(path, entry.line, entry.column),
          message: `not a balance (<amount> <asset> at <time>): ${entry.value}`,
        });
        return [];
      });
      const failed = (fields.get("failed_transfers")?.entries ?? []).flatMap((entry) => {
        const [, amount, asset, to, time, tx, nonce] =
          /^(\S+) (\S+) to (\S+) at (\S+) in (\S+)(?: nonce (\d+))?$/.exec(entry.value) ?? [];
        const stated = FailedTransfer.safeParse({
          to,
          asset: chainKey(asset ?? ""),
          amount,
          time,
          tx,
          ...(nonce !== undefined && { nonce: Number(nonce) }),
        });
        if (stated.success) return [stated.data];
        out.problems.push({
          source: at(path, entry.line, entry.column),
          message: `not a failed transfer (<amount> <asset> to <address> at <time> in <tx>): ${entry.value}`,
        });
        return [];
      });
      out.nodes.push({
        id: wallet,
        kind: "wallet",
        label: recordId ?? shorten(key),
        chain,
        address: key,
        ...(part && { part }),
        ...(Number.isInteger(stage) && stage >= 0 && stage < 100 && { stage }),
        ...(ledgers.length > 0 && { ledgers: ledgers.map(chainKey) }),
        ...(balances.length > 0 && { balances }),
        ...(failed.length > 0 && { failed }),
        source: at(path, address.line, address.column),
      });
      out.subject = wallet;
      edge("wikilink", note, wallet, address);
    } else {
      out.problems.push({
        source: at(path, address.line, address.column),
        message: addressFits("base", key)
          ? `an EVM address needs the chain it is on: ${key}`
          : `not a Solana address: ${addressText}`,
      });
    }
  }

  if (type === "transaction") {
    transaction(path, fields, out, note, edge);
    return out;
  }
  const idField = fields.get("id");
  if ((type !== "observation" && type !== "hypothesis") || !idField || !recordId) return out;

  // An observation or hypothesis record.
  const stated = fields.get("confidence");
  const confidence = confidenceOf(stated);
  if (stated && confidence === null) {
    out.problems.push({
      source: at(path, stated.line, stated.column),
      message: `${recordId} has a confidence that is not 0 to 1, high, medium or low`,
    });
  }
  const weight = confidence ?? 1;
  const links = (name: string) =>
    (fields.get(name)?.entries ?? []).map((entry) => ({ target: targetOf(entry.value), entry }));

  if (type === "observation") {
    // An observation is read from the chain, so it is always observed (ADR-031). One that states
    // another tier is reasoning filed as an observation: it is reported, never read as observed.
    const problem = (message: string) =>
      out.problems.push({ source: at(path, idField.line, idField.column), message });
    const stated = tierOf(fields);
    if (stated && stated !== "observed") {
      problem(`${recordId} states a ${stated} tier; an observation is always observed`);
      return out;
    }
    // `status` says whether the reading was checked: verified, cross-verified, or a draft.
    const written = text(fields.get("status"));
    const status = ObservationStatus.safeParse(written);
    if (written !== undefined && !status.success)
      problem(`${recordId} has an unknown status: ${written}`);
    if (fields.has("derived_from"))
      problem(`${recordId} lists derived_from; derivation belongs in a claim`);
    const record = nodeId.observation(recordId);
    out.nodes.push({
      id: record,
      kind: "observation",
      label: heading ?? recordId,
      tier: "observed",
      status: status.success ? status.data : null,
      confidence,
      source: at(path, idField.line, idField.column),
    });
    edge("wikilink", note, record, idField);
    for (const { target, entry } of links("supports"))
      edge("supports", record, nodeId.unresolved(target), entry, "observed", weight);
    for (const { target, entry } of links("contradicts"))
      edge("contradicts", record, nodeId.unresolved(target), entry, "observed", weight);
    return out;
  }

  const status = HypothesisStatus.safeParse(text(fields.get("status")) ?? "open");
  if (!status.success) {
    out.problems.push({
      source: at(path, idField.line, idField.column),
      message: `${recordId} has an unknown status: ${text(fields.get("status"))}`,
    });
    return out;
  }
  const record = nodeId.hypothesis(recordId);
  out.nodes.push({
    id: record,
    kind: "hypothesis",
    label: heading ?? recordId,
    status: status.data,
    confidence,
    source: at(path, idField.line, idField.column),
  });
  edge("wikilink", note, record, idField);
  // A hypothesis lists the evidence for and against it; the edge runs from the evidence to it.
  for (const { target, entry } of links("supports"))
    edge("supports", nodeId.unresolved(target), record, entry, "hypothesis", weight);
  for (const { target, entry } of links("contradicts"))
    edge("contradicts", nodeId.unresolved(target), record, entry, "hypothesis", weight);
  return out;
}

/**
 * A transaction note (`type: transaction`, ADR-031): its `tx` node; a `funds` edge from
 * `from_wallet` to `to_wallet` in exact lamports; a `pays-fee-for` edge from its fee payer and a
 * `signs` edge from each signer, wallet to transaction, the sender included. A wallet is a link to
 * its wallet note or an address; the index turns a wallet note into its wallet.
 */
function transaction(
  path: string,
  fields: Map<string, FrontmatterField>,
  out: Extraction,
  note: string,
  edge: EdgeMaker,
): void {
  const signatureField = fields.get("signature");
  const signature = text(signatureField);
  if (!signatureField || !signature || !SolanaSignature.safeParse(signature).success) {
    const where = signatureField ?? fields.get("type");
    out.problems.push({
      source: at(path, where?.line ?? 1, where?.column ?? 1),
      message: "transaction note has no Solana signature",
    });
    return;
  }
  out.nodes.push({
    id: nodeId.tx("solana", signature),
    kind: "tx",
    label: text(fields.get("id")) ?? shorten(signature, 8),
    chain: "solana",
    signature,
    source: at(path, signatureField.line, signatureField.column),
  });
  edge("wikilink", note, nodeId.tx("solana", signature), signatureField);

  const tier = tierOf(fields) ?? "observed";
  const confidence = confidenceOf(fields.get("confidence")) ?? 1;
  const seen = seenOf(text(fields.get("timestamp")));
  const wallet = (entry: FrontmatterItem) => {
    const named = parseWikilinks(entry.value)[0]?.target;
    if (named) return nodeId.unresolved(named);
    const address = entry.value.trim();
    if (!SolanaAddress.safeParse(address).success) {
      out.problems.push({
        source: at(path, entry.line, entry.column),
        message: "transaction wallet is not a link or a Solana address",
      });
      return undefined;
    }
    const id = nodeId.wallet("solana", address);
    out.nodes.push({
      id,
      kind: "wallet",
      label: shorten(address),
      chain: "solana",
      address,
      source: at(path, entry.line, entry.column),
    });
    return id;
  };
  const one = (name: string) => fields.get(name)?.entries[0];
  const fromEntry = one("from_wallet");
  const receivers = fields.get("to_wallet")?.entries ?? [];
  const toEntry = receivers[0];
  const from = fromEntry && wallet(fromEntry);
  const to = toEntry && receivers.length === 1 ? wallet(toEntry) : undefined;

  // The exact amount, most exact field first: whole lamports, then SOL as a decimal. A total over
  // one receiver is that transfer; `amount_observed` is rounded for display and never read.
  const whole = one("amount_lamports_verified") ?? one("amount_lamports");
  const decimal = one("amount_sol_verified") ?? one("amount") ?? one("amount_total");
  const written = whole ?? decimal;
  const asset = (text(fields.get("asset")) ?? "SOL").toUpperCase();
  const problem = (where: { line: number; column: number }, message: string) =>
    out.problems.push({ source: at(path, where.line, where.column), message });
  if (receivers.length > 1) {
    problem(
      toEntry ?? signatureField,
      "transaction note sends to several wallets; its transfers come from tables",
    );
  } else if (!from || !to) {
    problem(
      fromEntry ?? toEntry ?? signatureField,
      "transaction note names no sender or no receiver",
    );
  } else if (!written) {
    problem(
      one("amount_observed") ?? signatureField,
      fields.has("amount_observed")
        ? "transaction note gives only a rounded amount"
        : "transaction note has no amount",
    );
  } else if (asset !== "SOL") {
    problem(written, "transaction amount is in a token whose decimals are unknown");
  } else {
    const units = whole
      ? /^(?:0|[1-9]\d*)$/.test(whole.value)
        ? BigInt(whole.value)
        : undefined
      : decimalToUnits(written.value, 9);
    if (units === undefined) {
      problem(written, "transaction amount does not convert to whole lamports");
    } else {
      out.edges.push({
        id: `funds:${path}:${written.line}`,
        kind: "funds",
        from,
        to,
        amount: { chain: "solana", asset: "SOL", units, decimals: 9 },
        tx: signature,
        confidence,
        tier,
        ...seen,
        source: at(path, written.line, written.column),
      });
    }
  }

  const roles = new Set<string>();
  for (const [field, kind] of [
    ["fee_payer", "pays-fee-for"],
    ["signers", "signs"],
  ] as const) {
    for (const entry of fields.get(field)?.entries ?? []) {
      const actor = wallet(entry);
      const id = `${kind}:${signature}:${actor}`;
      if (!actor || roles.has(id)) continue;
      roles.add(id);
      out.edges.push({
        id,
        kind,
        from: actor,
        to: nodeId.tx("solana", signature),
        tx: signature,
        confidence,
        tier,
        ...seen,
        source: at(path, entry.line, entry.column),
      });
    }
  }
}
