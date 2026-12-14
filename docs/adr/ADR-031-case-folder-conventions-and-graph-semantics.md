# ADR-031: Case-folder conventions and knowledge-graph semantics

- **Status:** accepted 2026-12-14
- **Date:** 2026-12-14
- **Deciders:** Storm (Victor Nwachukwu)

## Context
M4 built the knowledge graph's extractors (BW-04-11) and index (BW-04-12). Doing so fixed rules that no ADR states: which files and fields the graph reads, how a link name finds its target, what each edge means, and what an edge gets when a file doesn't say. These rules are data contracts. Case folders, golden tests, the JSON Schema (ADR-029), the Rust core (M5), every view (M6) and the agent harness (M10) will depend on them, so they need a decision before more is built on them. Checking them against the replay (ADR-027) also turned up a conflict over hypothesis statuses. A local run over three real vaults (KYLIE, Farm B and Rain; counts only, nothing kept) then showed that real cases use other conventions than the first extractors expected. The graph read almost none of their observations, transactions or transfer tables.

## Decision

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

## Real-vault conventions (BW-04-19)
The graph reads these too, because existing cases are written this way:
- **`evidence_state`** is the evidence tier (`observed`, `cross-verified` read as observed, and `derived`, `hypothesis` as written). `tier` stays the Burn spelling.
- **Confidence words.** `confidence: high | medium | low` is kept as the word, unchanged, and never turned into a made-up number. An edge carries either a number from 0 to 1 or one of the three words.
- **Transaction notes.** A note with `type: transaction` (signature, from and to wallets, fee payer, signers) is a `tx` node with its `funds` and `signs-for` edges.
- **Real transfer tables:** `from_address`/`to_address` with `lamports`; `source`/`target` with `sol`, which converts to exact lamports; and wallet-history exports with `From`/`To`/`Amount`.
- **Mentions.** Plain text that names something the case defines becomes a link marked as a mention, told apart from a written `[[link]]`. That covers a record id (`OBS-002`), a wallet label, an address, or a note's title or alias used as a phrase. A mention is never stronger evidence than the record it points at.

The local conformance check (BW-04-18) runs over real vaults on Storm's machine and reports counts only. It is how these conventions are checked against reality, and how new ones are found.

## Decided (Storm, 2026-12-14)
1. **Hypothesis vocabulary: follow the replay.** Statuses are `open | weakened | closed`, not ADR-021's `open | supported | rejected`. The replay's evidence effects map onto the graph: `strengthens` → `supports`, `weakens` and `closes` → `contradicts`; `reframes` stays an edge property until a view needs it. ADR-021 and the BW-04-02 schema are amended to match.
2. **"Receipt" is ADR-025's chain read.** ADR-021's claim-to-record link is a "citation".
3. **Replay amounts:** read `amount.raw` as exact base units; the replay's numeric `lamports` is legacy.
4. **Names resolve case-insensitively,** as in Obsidian.
5. **Budgets are measured in CI.** CI's machine is the reference for the 1.5s build and the 50ms main-thread rule, and BW-04-16's benchmarks gate regressions over 10%.
6. **Confidence words are kept as words** (see "Real-vault conventions").
7. **Plain-text mentions are links,** marked as mentions: ids, wallet labels, addresses, and phrases that name another part of the case.

## Alternatives considered
Leaving these rules in code comments and READMEs. Then the Rust core and the agent harness would have to reverse-engineer them, and nobody would have decided them.

## Consequences
Once accepted, changing any rule above means amending this ADR and updating the golden files in `packages/fixtures/test/__golden__/` in the same commit. The golden files then show exactly what the change does to a real-shape case.
