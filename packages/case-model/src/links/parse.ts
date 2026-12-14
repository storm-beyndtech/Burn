import { Tier } from "../schema/primitives";

/**
 * Wikilinks and claim blocks in Markdown (ADR-020), with 1-based positions so every graph edge can
 * point at the exact place it came from. Lines and columns count UTF-16 code units, as editors do.
 * Links inside fenced code blocks and inline code are text, not links.
 */

export interface Wikilink {
  /** The note, record or receipt named, trimmed: `WAL-001` in `[[WAL-001#Notes|the hub]]`. */
  target: string;
  /** The text after `|`, when there is one. */
  alias?: string;
  /** A heading after `#`, or a block id after `#^`. */
  heading?: string;
  block?: string;
  /** `![[…]]` embeds the target instead of linking to it. */
  embed: boolean;
  line: number;
  column: number;
  raw: string;
}

const LINK = /(!?)\[\[([^[\]\n]+?)\]\]/g;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/** Blanks out inline code spans so their contents can't match, keeping every other column. */
function withoutInlineCode(line: string): string {
  return line.replace(/(`+)(?:(?!\1)[\s\S])+?\1/g, (span) => " ".repeat(span.length));
}

/**
 * Each line of `text` that isn't inside a fenced code block, with its 1-based number. Inline code is
 * blanked unless `keepInlineCode` is set.
 */
export function proseLines(
  text: string,
  firstLine = 1,
  keepInlineCode = false,
): { line: number; text: string }[] {
  const lines: { line: number; text: string }[] = [];
  let fence: string | null = null;
  text.split("\n").forEach((raw, index) => {
    const content = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    const opener = FENCE.exec(content)?.[1];
    if (fence) {
      if (opener && opener[0] === fence[0] && opener.length >= fence.length) fence = null;
      return;
    }
    if (opener) {
      fence = opener;
      return;
    }
    lines.push({
      line: firstLine + index,
      text: keepInlineCode ? content : withoutInlineCode(content),
    });
  });
  return lines;
}

function linksIn(line: string, lineNumber: number, offset = 0): Wikilink[] {
  const links: Wikilink[] = [];
  for (const match of line.matchAll(LINK)) {
    const inner = match[2] ?? "";
    const bar = inner.indexOf("|");
    const reference = (bar === -1 ? inner : inner.slice(0, bar)).trim();
    const hash = reference.indexOf("#");
    const target = (hash === -1 ? reference : reference.slice(0, hash)).trim();
    if (!target) continue; // [[#heading]] points inside the same note
    const anchor = hash === -1 ? "" : reference.slice(hash + 1).trim();
    const link: Wikilink = {
      target,
      embed: match[1] === "!",
      line: lineNumber,
      column: offset + (match.index ?? 0) + 1,
      raw: match[0],
    };
    if (bar !== -1) link.alias = inner.slice(bar + 1).trim();
    if (anchor.startsWith("^")) link.block = anchor.slice(1);
    else if (anchor) link.heading = anchor;
    links.push(link);
  }
  return links;
}

/** Every wikilink in `text`, in reading order. */
export function parseWikilinks(text: string, firstLine = 1): Wikilink[] {
  return proseLines(text, firstLine).flatMap(({ line, text: content }) => linksIn(content, line));
}

/**
 * The text that can mention something by name (ADR-031): prose lines with every written wikilink
 * blanked, so a link isn't also read as a mention. Inline code stays, because a case often writes
 * an id or an address there (`` `[[TX-002]]` ``, which Obsidian shows as text); fenced code doesn't.
 */
export function mentionLines(text: string, firstLine = 1): { line: number; text: string }[] {
  return proseLines(text, firstLine, true).map(({ line, text: content }) => {
    let kept = content;
    for (const match of withoutInlineCode(content).matchAll(LINK)) {
      const start = match.index ?? 0;
      kept =
        kept.slice(0, start) + " ".repeat(match[0].length) + kept.slice(start + match[0].length);
    }
    return { line, text: kept };
  });
}

export interface ClaimBlock {
  tier: Tier;
  confidence: number;
  /** The block's `^id`, or null when it has none. */
  blockId: string | null;
  /** The claim's words, without the callout markers, the block id or line breaks. */
  text: string;
  line: number;
  column: number;
  endLine: number;
  /** Wikilinks inside the claim: what it rests on. */
  links: Wikilink[];
}

const CLAIM_HEADER = /^(\s*>\s*)\[!claim\s+([a-z]+)\s+([0-9.]+)\]\s?(.*)$/;
const BLOCK_ID = /(?:^|\s)\^([A-Za-z0-9-]+)\s*$/;

/**
 * Claim blocks: a callout that starts `> [!claim tier confidence]` and runs while lines start with
 * `>`. A header with an unknown tier or a confidence outside 0–1 isn't a claim; the callout stays
 * ordinary text.
 */
export function parseClaimBlocks(text: string, firstLine = 1): ClaimBlock[] {
  const lines = proseLines(text, firstLine);
  const claims: ClaimBlock[] = [];
  for (let index = 0; index < lines.length; index++) {
    const header = lines[index];
    const match = header ? CLAIM_HEADER.exec(header.text) : null;
    if (!header || !match) continue;
    const tier = Tier.safeParse(match[2]);
    const confidence = Number(match[3]);
    if (
      !tier.success ||
      !(confidence >= 0 && confidence <= 1) ||
      !/^\d+(\.\d+)?$/.test(match[3] ?? "")
    )
      continue;

    const body: { line: number; text: string; offset: number }[] = [];
    const prefix = match[1] ?? "";
    const headerText = match[4] ?? "";
    body.push({
      line: header.line,
      text: headerText,
      offset: header.text.length - headerText.length,
    });
    let end = header.line;
    while (index + 1 < lines.length) {
      const next = lines[index + 1];
      if (!next || next.line !== end + 1 || !/^\s*>/.test(next.text)) break;
      const marker = /^\s*>\s?/.exec(next.text)?.[0] ?? "";
      body.push({ line: next.line, text: next.text.slice(marker.length), offset: marker.length });
      end = next.line;
      index++;
    }

    let blockId: string | null = null;
    const last = body[body.length - 1];
    const id = last ? BLOCK_ID.exec(last.text) : null;
    if (last && id) {
      blockId = id[1] ?? null;
      last.text = last.text.slice(0, id.index);
    }
    claims.push({
      tier: tier.data,
      confidence,
      blockId,
      text: body
        .map((part) => part.text.trim())
        .filter(Boolean)
        .join(" "),
      line: header.line,
      column: prefix.length + 1,
      endLine: end,
      links: body.flatMap((part) => linksIn(part.text, part.line, part.offset)),
    });
  }
  return claims;
}
