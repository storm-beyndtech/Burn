import { parseClaimBlocks, parseWikilinks } from "../../links/parse";
import { SolanaAddress } from "../../schema/chain";
import { Confidence, Tier } from "../../schema/primitives";
import { type EdgeKind, type GraphEdge, nodeId } from "../types";
import { at, type Extraction, emptyExtraction, shorten } from "./extraction";
import { type FrontmatterField, items, parseFrontmatter, text } from "./frontmatter";

const STATUSES = new Set(["open", "supported", "rejected"]);

/**
 * A Markdown note: the note itself; its wikilinks; its claim blocks with what they cite; a wallet
 * when its frontmatter names an address; and, when its frontmatter says `type: observation` or
 * `type: hypothesis` with an `id`, that record and its supports, contradicts and derived-from links.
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
  out.nodes.push({
    id: note,
    kind: "note",
    label: text(fields.get("id")) ?? heading ?? stem,
    path,
    source: at(path, 1),
  });

  const edge = (
    kind: EdgeKind,
    from: string,
    to: string,
    source: { line: number; column: number },
    tier: Tier = "observed",
    confidence = 1,
  ) => {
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

  // A wallet named by the note.
  const address = fields.get("address");
  const addressText = text(address);
  if (address && addressText !== undefined) {
    if (SolanaAddress.safeParse(addressText).success) {
      const wallet = nodeId.wallet("solana", addressText);
      out.nodes.push({
        id: wallet,
        kind: "wallet",
        label: text(fields.get("id")) ?? shorten(addressText),
        chain: "solana",
        address: addressText,
        source: at(path, address.line, address.column),
      });
      edge("wikilink", note, wallet, address);
    } else {
      out.problems.push({
        source: at(path, address.line, address.column),
        message: `not a Solana address: ${addressText}`,
      });
    }
  }

  // An observation or hypothesis record.
  const type = text(fields.get("type"));
  const idField = fields.get("id");
  const recordId = text(idField);
  if ((type !== "observation" && type !== "hypothesis") || !idField || !recordId) return out;
  const stated = fields.get("confidence");
  const confidence =
    typeof stated?.value === "number" && Confidence.safeParse(stated.value).success
      ? stated.value
      : 1;
  const links = (field: FrontmatterField | undefined) =>
    items(field).map((target) => ({ target, field }));

  if (type === "observation") {
    const tier = Tier.safeParse(text(fields.get("tier")));
    if (!tier.success) {
      out.problems.push({
        source: at(path, idField.line, idField.column),
        message: `${recordId} has no tier`,
      });
      return out;
    }
    const record = nodeId.observation(recordId);
    out.nodes.push({
      id: record,
      kind: "observation",
      label: heading ?? recordId,
      tier: tier.data,
      source: at(path, idField.line, idField.column),
    });
    edge("wikilink", note, record, idField);
    for (const { target, field } of links(fields.get("supports"))) {
      if (field) edge("supports", record, nodeId.unresolved(target), field, tier.data, confidence);
    }
    for (const { target, field } of links(fields.get("contradicts"))) {
      if (field)
        edge("contradicts", record, nodeId.unresolved(target), field, tier.data, confidence);
    }
    for (const { target, field } of links(fields.get("derived_from"))) {
      if (field)
        edge("derived-from", record, nodeId.unresolved(target), field, tier.data, confidence);
    }
    return out;
  }

  const status = text(fields.get("status")) ?? "open";
  if (!STATUSES.has(status)) {
    out.problems.push({
      source: at(path, idField.line, idField.column),
      message: `${recordId} has an unknown status: ${status}`,
    });
    return out;
  }
  const record = nodeId.hypothesis(recordId);
  out.nodes.push({
    id: record,
    kind: "hypothesis",
    label: heading ?? recordId,
    status: status as "open" | "supported" | "rejected",
    source: at(path, idField.line, idField.column),
  });
  edge("wikilink", note, record, idField);
  // A hypothesis lists the evidence for and against it; the edge runs from the evidence to it.
  for (const { target, field } of links(fields.get("supports"))) {
    if (field) edge("supports", nodeId.unresolved(target), record, field, "hypothesis", confidence);
  }
  for (const { target, field } of links(fields.get("contradicts"))) {
    if (field)
      edge("contradicts", nodeId.unresolved(target), record, field, "hypothesis", confidence);
  }
  return out;
}
