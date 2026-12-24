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
  - **Frontmatter** is read as flat `key: value` lines, inline lists, and block lists (`key:` followed by `- item` lines), each item with its own position; other nested YAML isn't read. A `[[link]]` in any field without a meaning of its own is a `wikilink` edge. These keys mean something to the graph:
    - `address`: the note is about that wallet (a `wallet` node, linked from the note).
    - `type: observation` with `id`: an `observation` record, always observed (see "Observations are observed"). Its `supports` and `contradicts` lists become edges from it.
    - `type: hypothesis` with `id` and `status`: a `hypothesis` record. Its `supports` and `contradicts` lists become edges from that evidence to it.
    - `confidence`: a number from 0 to 1 or a word (see "Real-vault conventions"), used for those edges.
- **Transfer tables** (`*.csv`) whose header has `signature`, `source`, `target` and `lamports`, with `slot`, `block_time` and `fee_payer` optional, and the real formats listed under "Real-vault conventions". Each row is a `funds` edge in exact lamports. Its fee payer is a `pays-fee-for` edge from that wallet to the transaction, one per transaction, even when the payer is the sender. Wallets and transactions become nodes.
- **Launch lists** (`*.json`, ADR-045): a list, at any depth of the file, whose items have a `mint` and a `creator` or `creator_or_fee_payer`. Each item is a `token` node, labelled by its `id`, and a `launches` edge from the creator's wallet, in the transaction and at the time the item gives.
- **Saved transactions** (`*.json`, `*.jsonl`, BW-07-21): the node's own `getTransaction` answers, as amendment 10 says.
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
- Edges from an observation are `observed`; edges declared by a hypothesis are `hypothesis`. Both take the record's `confidence` when it gives one, else 1, meaning "the record states this link".
- Edges from transfer rows are `observed`, confidence 1, seen at the row's `block_time`. A missing time is `null`, shown as undated, never guessed.

## Real-vault conventions (BW-04-19)
The graph reads these too, because existing cases are written this way:
- **`evidence_state`** is the evidence tier (`observed`, `cross-verified` read as observed, and `derived`, `hypothesis` as written). `tier` stays the Burn spelling.
- **Confidence words.** `confidence: high | medium | low` is kept as the word, unchanged, and never turned into a made-up number. An edge carries either a number from 0 to 1 or one of the three words.
- **Transaction notes.** A note with `type: transaction` (signature, from and to wallets, fee payer, signers) is a `tx` node with its `funds` edge, a `pays-fee-for` edge from its fee payer and a `signs` edge from each signer.
- **Real transfer tables:** `from_address`/`to_address` with `lamports`; `source`/`target` with `sol`, which converts to exact lamports; and wallet-history exports with `From`/`To`/`Amount`.
- **Mentions.** Plain text that names something the case defines becomes a link marked as a mention, told apart from a written `[[link]]`. That covers a record id (`OBS-002`), a wallet label, an address, or a note's title or alias used as a phrase. A mention is never stronger evidence than the record it points at.

The local conformance check (BW-04-18) runs over real vaults on Storm's machine and reports counts only. It is how these conventions are checked against reality, and how new ones are found.

### Reading rules the conformance check settled (BW-04-19, 2026-12-14)
- **Observations are observed (Storm, 2026-12-14).** An observation is read from the chain, so its tier is always observed. Its `status` says whether the reading was checked: `verified`, `cross-verified`, or `draft` (written down, not yet checked, no evidence attached); a missing status is unstated, and any other status is reported while the observation is still read. Derived and hypothesis reasoning lives in claims (`> [!claim derived …]`) and hypotheses: an observation that states another `tier` or `evidence_state` is reported and not read, and an observation's `derived_from` is reported and not read. Views show the status, so a draft never passes for checked evidence.
- **Transaction notes:** the amount is the most exact field given: `amount_lamports_verified` or `amount_lamports` (whole lamports), then `amount_sol_verified`, `amount` or a single receiver's `amount_total` (decimal SOL). `amount_observed` is rounded for display and never read. A note that sends to several wallets, gives only a rounded amount, or isn't in SOL is reported; its transfers come from the tables. `fee_payer` is a `pays-fee-for` edge and each of `signers` a `signs` edge, from the wallet to the transaction, the sender included. A note with no tier reads as observed, like a transfer row.
- **Transfer tables:** column names are compared lowercased with other characters as `_` (`Token Address` is `token_address`). The sender is `from_address`, `from` or `source`; the receiver `to_address`, `to` or `target`; the amount whole `lamports`, decimal `sol`, or an export's `amount` with its `token` (a sign is dropped; the columns give the direction). The time is `block_time`, `date_time`, `datetime` or `timestamp`, as ISO 8601 or Unix seconds; a bare date is a whole day (amendment 11), as is `date_wat`, a day in WAT. A row with an `err` is a failed transaction and is reported, not read. A token row is reported until its decimals are known. A row `kind` of `transfer`, `sol_transfer`, `wsol_close`, `return` or `<purpose>_fund` moves SOL; `cosign` is a `cosigns` edge from the row's sender to its receiver, as the row states it; any other kind records something else and is reported; a transfer with no amount is reported.
- **One transfer, many files:** the same transfer (transaction, sender, receiver, asset, amount, and its place among identical rows in one file) recorded by a transaction note, a table and both wallets' exports is one `funds` edge, from the first file read (notes before tables). In a transfer, a link to a wallet note stands for the note's wallet.
- **Mentions:** the names are record ids, notes' `id`, `public_label`, `aliases` and first heading, wallet addresses and transaction signatures. A name is mentionable only if it has a digit or a space, or is a chain key, so one ordinary word (`Timeline`) never matches. Names compare word by word and exactly; a name two things share is ambiguous and never matched; an id names its record, as a link does. Plain text is the body (inline code included, fenced code not) and the frontmatter fields without a meaning of their own. A note mentions each thing once, at its first mention, and not at all when it already links to it. A `mentions` edge is observed with confidence 1: it states that the text names the thing, not that anything about it is true.

## Decided (Storm, 2026-12-14)
1. **Hypothesis vocabulary: follow the replay.** Statuses are `open | weakened | closed`, not ADR-021's `open | supported | rejected`. The replay's evidence effects map onto the graph: `strengthens` → `supports`, `weakens` and `closes` → `contradicts`; `reframes` stays an edge property until a view needs it. ADR-021 and the BW-04-02 schema are amended to match.
2. **"Receipt" is ADR-025's chain read.** ADR-021's claim-to-record link is a "citation".
3. **Replay amounts:** read `amount.raw` as exact base units; the replay's numeric `lamports` is legacy.
4. **Names resolve case-insensitively,** as in Obsidian.
5. **Budgets are measured in CI.** CI's machine is the reference for the 1.5s build and the 50ms main-thread rule, and BW-04-16's benchmarks gate regressions over 10%.
6. **Confidence words are kept as words** (see "Real-vault conventions").
7. **Plain-text mentions are links,** marked as mentions: ids, wallet labels, addresses, and phrases that name another part of the case.

## Amended (Storm, 2026-12-17, BW-04-22)
8. **Transaction roles are kept apart.** `signs-for` said "signs or pays fees for another wallet" and drew a line from a fee payer to each sender it paid for. That reads as a link between wallets that the chain doesn't state: a sponsor can pay fees for wallets it neither owns nor funds. It is replaced by what the source says. `pays-fee-for` runs from the fee payer to the transaction and `signs` from each listed signer to the transaction, one edge per transaction, role and wallet, however many files record it (notes before tables, as for transfers). `cosigns` keeps a table's `cosign` row as it states it, from its sender to its receiver. A fee payer or signer with no transaction to attach to is reported, not drawn. Only `funds` edges move value: totals and funds-only paths read nothing else. A view may draw a payer beside the wallets it paid for, but that line keeps the transactions, the role and the times; it never becomes a transfer.

## Amended (Storm, 2026-12-22, BW-06-32)
9. **Launch lists are read** (ADR-045). The same launch in two files is one edge, as for a transfer; two files that name different creators for one token keep both, each with its file. An item with no mint, no creator, or a creator that is neither an address nor a record id is reported, not read. A launch with no time of its own is undated.

## Amended (Storm, 2026-12-23, BW-07-21)
10. **Transactions saved as files are read.** A `.json` or `.jsonl` file that holds the node's decoded `getTransaction` answer (`jsonParsed`), alone, in its `result`, or anywhere in a list or an object, gives what the Rust adapter (BW-05-05) reads from the same answer:
    - a `tx` node, a `pays-fee-for` edge from the first account and a `signs` edge from every signer;
    - a `funds` edge for each instruction that states a transfer: SOL sent or put into a new account, and token transfers in the token's own units. Its position is the instruction's (ADR-032), so a table that states positions, or the same values, records the same transfer. A token transfer runs between the token accounts' owners as that transaction's balances name them, and between the token accounts themselves when they don't.
    - Everything is observed, at the answer's `blockTime`.
    - Reported, not read: a failed transaction, one the node returned undecoded, and an amount too large for JSON to keep exact.
    - A program can also move SOL with no transfer instruction. The answer shows that only as changed balances, so no edge is drawn for it, and a case's transfers aren't all of its value.
    - Burn's own `receipts/` are left out: `transfers/` already holds what they say.

## Amended (Storm, 2026-12-23, BW-07-22)
11. **A whole day is a date.** A time given as a day alone (`2026-09-13`), in a transfer table, a transaction note or a launch list, was read as undated. It now means some time that day.
    - The edge is seen from the day's first moment to its last. Cases are written in WAT (UTC+1) or in UTC and a bare day doesn't say which, so it runs from its start in WAT to its end in UTC, 25 hours: `firstSeen` is `2026-09-13T00:00:00+01:00` and `lastSeen` is `2026-09-13T23:59:59.999Z`. In a column named `date_wat` it is the day in WAT alone, so it ends at `23:59:59.999+01:00`.
    - Whatever asks about order or a time window asks whether that day allows it: a payment that day could have come before a launch that day, or after it.
    - A view places it at the start of the day in UTC and shows the day, saying no time is given. It never shows a time.
    - A day that doesn't exist (`2026-02-30`), a range of days, and a month are undated, as before.

## Amended (Storm, 2026-12-24, BW-07-23)
12. **A transfer with no signature is reported, not proved.** A transfer table can name no transaction for a row, as cases from other investigators often do. Nobody can check such a row against the chain. It was drawn and counted like one that names its transaction.
    - A `funds` or `cosigns` edge whose tier is `observed` and whose `tx` is `null` is **reported**. The tiers don't change: `observed` still says what kind of statement the source makes. Reported is worked out from the two fields, so the index and its golden files stay as they are.
    - A reported transfer is read, drawn, dated, searched and traced like any other, so it can guide an investigation. Every view draws it differently from observed money and says how many there are. A link that sums several transfers is reported only when none of them names a transaction.
    - A table with no signature column was read this way already. A row whose signature is blank, in a table that has the column, was skipped as incomplete; it is now read as reported.
    - An edge filter takes `reported` beside the tiers, and `observed` no longer lets a reported transfer through.
    - It is not evidence. An evidence query (ADR-032) never matches one, never adds its amount to a total and never takes a path through it. It counts those it left out, and its summary says so. Whatever Burn publishes as proved rests on evidence queries.
    - It stops being reported when its row names its transaction. BW-11-14 finds that transaction for the investigator to confirm.
    - A launch with no transaction isn't covered by this rule yet.

## Alternatives considered
Leaving these rules in code comments and READMEs. Then the Rust core and the agent harness would have to reverse-engineer them, and nobody would have decided them.

## Consequences
Once accepted, changing any rule above means amending this ADR and updating the golden files in `packages/fixtures/test/__golden__/` in the same commit. The golden files then show exactly what the change does to a real-shape case.

## Amended by ADR-042 (2026-12-18)
Transfer tables that `burn fetch` writes (`transfers/<signature>.csv`) add two columns this ADR doesn't read yet: `receipt`, the digest of the receipt a row came from, and `units`, a token amount in base units. Every table has all the columns, so a token row leaves `lamports` empty; until a ticket reads `units` with the mint's decimals, such a row is reported, not read.
