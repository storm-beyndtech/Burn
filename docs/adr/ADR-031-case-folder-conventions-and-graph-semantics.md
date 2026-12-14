# ADR-031: Case-folder conventions and knowledge-graph semantics

- **Status:** proposed
- **Date:** 2026-12-14
- **Deciders:** Storm (Victor Nwachukwu)

## Context
M4 built the knowledge graph's extractors (BW-04-11) and index (BW-04-12). Doing so fixed rules that no ADR states: which files and fields the graph reads, how a link name finds its target, what each edge means, and what an edge gets when a file doesn't say. These rules are data contracts. Case folders, golden tests, the JSON Schema (ADR-029), the Rust core (M5), every view (M6) and the agent harness (M10) will depend on them, so they need a decision before more is built on them. Checking them against the replay (ADR-027) also turned up a conflict, which is open question 1.

## Decision (proposed)

### What the graph reads in a case folder
- **Markdown notes** (`*.md`). Each is a `note` node. It's labelled by its frontmatter `id`, else its first `#` heading, else its file name.
  - `[[wikilinks]]` (with `|alias`, `#heading`, `#^block` and `![[embeds]]`) are `wikilink` edges. Links in fenced or inline code are text.
  - **Claim blocks**, `> [!claim tier confidence] … ^id` (ADR-020), are `claim` nodes. Each wikilink inside one is a `cites` edge carrying the claim's tier and confidence. A callout with an unknown tier, or a confidence outside 0–1, isn't a claim.
  - **Frontmatter** is read as flat `key: value` lines and inline lists; nested YAML isn't read. These keys mean something to the graph:
    - `address`: the note is about that wallet (a `wallet` node, linked from the note).
    - `type: observation` with `id` and `tier`: an `observation` record. Its `supports`, `contradicts` and `derived_from` lists become edges from it.
    - `type: hypothesis` with `id` and `status`: a `hypothesis` record. Its `supports` and `contradicts` lists become edges from that evidence to it.
    - `confidence`: a number from 0 to 1, used for those edges.
- **Transfer tables** (`*.csv`) whose header has `signature`, `source`, `target` and `lamports`, with `slot`, `block_time` and `fee_payer` optional. Each row is a `funds` edge in exact lamports. Where the fee payer isn't the source, there is also one `signs-for` edge per transaction. Wallets and transactions become nodes.
- Every other file is ignored by the graph for now, but still listed and readable through `CaseSource`.
- Input the graph can't read is reported as a problem with its file and position. It is never guessed at or dropped quietly.

### Ids, names and merging
- **Node ids** are one rule per kind: `note:<path>`, `wallet:solana:<address>`, `tx:solana:<signature>`, `observation:<id>`, `hypothesis:<id>`, `claim:<path>#^<block>`, `unresolved:<name>`. So the same thing seen in two files is one node.
- **Link names resolve** in this order:
  1. records by id (`OBS-001`);
  2. notes by path without the extension;
  3. notes by file name, case-insensitively as Obsidian does, the shortest path winning a tie;
  4. transactions by signature, then wallets by address.
  
  A name that resolves to nothing stays an `unresolved` node, with every place it was written.
- **Merging:** notes are read before tables, so a note's label wins (`WAL-002`, not `EiSz…5VQJ`). A node keeps every file position it was seen at.

### What an edge gets when a file doesn't say
- Structural edges (wikilinks, a note to its record, claim or wallet) are `observed`, confidence 1. They state that the link is written in the file, not that what it claims is true.
- Edges from an observation take its `tier`; edges declared by a hypothesis are `hypothesis`. Both take the record's `confidence` when it gives one, else 1, meaning "the record states this link".
- Edges from transfer rows are `observed`, confidence 1, seen at the row's `block_time`. A missing time is `null`, shown as undated, never guessed.

## Open questions for Storm
1. **Hypothesis vocabulary (a conflict).** ADR-021 and BW-04-02 use `status: open | supported | rejected`. The replay (`case-model.ts`), which ADR-027 makes the reference, uses `status: open | weakened | closed`, and links evidence with four effects: `strengthens | weakens | closes | reframes`. The graph has only `supports` and `contradicts`. Proposal: follow the replay. Statuses become `open | weakened | closed`. `strengthens` maps to `supports`, `weakens` and `closes` to `contradicts`, and `reframes` stays an edge property until a view needs it. ADR-021 is amended to match.
2. **"Receipt" means two things:** a citation link (ADR-021) and a chain read that `burn verify` re-checks (ADR-025). Proposal: call ADR-021's a "citation", and keep "receipt" for ADR-025.
3. **Lamports as numbers in the replay model.** `CaseRelation.lamports?: number` (ported in BW-04-03) loses precision above 2^53, against ADR-021's bigint. Proposal: when the replay model is mapped into the graph, read `amount.raw` and treat `lamports` as legacy.
4. **Case-insensitive names.** Obsidian resolves `[[wal-001]]` to `WAL-001.md`, and so does the graph. Keep that, or make names exact?
5. **Where budgets are measured.** The launch-desk build (1.5s) and the main-thread rule (50ms) are checked in headless Chromium on whatever machine runs CI. BW-04-16 adds benchmarks with a 10% regression gate. Is CI's machine the reference, or should the budget carry a hardware note?

## Alternatives considered
Leaving these rules in code comments and READMEs. Then the Rust core and the agent harness would have to reverse-engineer them, and nobody would have decided them.

## Consequences
Once accepted, changing any rule above means amending this ADR and updating the golden files in `packages/fixtures/test/__golden__/` in the same commit. The golden files then show exactly what the change does to a real-shape case.
