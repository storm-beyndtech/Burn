# ADR-053: Windows, every transfer between two moments

- **Status:** accepted 2026-12-30
- **Date:** 2026-12-30
- **Deciders:** Storm (Victor Nwachukwu)

## Context
`burn fetch` reads one transaction, or one address's newest transactions. Some questions aren't about one address: who else did this wallet's funder pay that minute, or which wallets were all funded at once. One wallet's history holds one thread of that. Answering needs every transfer in a stretch of the chain, whoever made it.

Two things make a stretch harder than an address:

- **A missing block looks like a quiet one.** Solana skips slots, so an empty slot is normal. A node answers `-32007` or `-32009` for a slot that "was skipped, or missing": the same words for "nothing happened" and "I don't have it". A list of blocks from a node that lost some is short, and nothing says so.
- **Blocks are large.** Measured on mainnet in 2026, a decoded block is 4 to 12 MB of JSON, and there are 150 to 280 of them a minute. The responses for ten minutes of chain run to between 12 and 18 GB. ADR-042 keeps every response in the case folder, which can't hold here.

## Decision

### 1. A window is a stretch of slots
`burn fetch --chain solana --rpc <url> --from <slot|time> --to <slot|time>` reads `[from, to)`, half-open as ADR-032's bounds are, at `finalized` only, so a window can't change under a second run.

A time becomes a slot through two blocks: the last one before that time and the first one at or after it, where the second names the first as its parent. Both headers are kept as receipts, so the boundary can be checked.

### 2. The chain says which slots were empty
Every block names its parent's slot and hash. So each slot in a window is one of three things:

| State | Rule |
|---|---|
| **read** | its block was read, and no other block that was read says otherwise |
| **skipped** | a block that was read names a parent before this slot, so nothing was built on it |
| **not read** | everything else, with the reason |

The first block at or after `to` is read too (its header only), so the window's last slots are settled the same way. A node's "skipped" error proves nothing, an empty answer is a failed read (a public node gave one for a block it had served minutes before), and a node's list of blocks only says where to start: a block that a later one names and the list left out is asked for by its slot.

A slot that isn't proved is a gap. It never counts as empty, and the run ends with exit code 3. So does a contradiction: a block read in a slot that a later one says was skipped, or whose hash isn't the one the next block names.

### 3. What is written
```
windows/<network>-<from>-<to>/
  window.json            what was asked, what each part of it is, and the counts
  blocks/<slot>.csv      the block's transfers, one row each, in the block's order
  blocks/<slot>.json     the block: hash, parent, time, counts, and the table's SHA-256
```

- **The table** has ADR-042's columns without `receipt`, which would be the same on every row; the block's file holds it. A block with no transfers has a table with only its header, so "nothing moved" is a file and "not read" is none.
- **The block's `.json` is written last.** A reader that sees it can read the table. That is how something else can work on a window while it is still being read.
- **`window.json` says how far that reader can trust a "no".** It lists the unbroken runs of slots that are settled and the gaps with their reasons. It has no single "complete" flag (ADR-032): slots not read, transactions not decoded and balances that moved more than the transfers say are three separate counts.
- **Running the same command again carries on.** A block whose files agree is kept; a missing one, or one whose table no longer matches, is read.
- **`--max-blocks`** (default 1000) stops a run that would read more than was meant. What's left is a gap with that reason, and the next run goes on from there.

### 4. The responses aren't kept
A window keeps each block's digest, not its response, and doesn't use the receipt cache. This departs from ADR-025, which keeps the raw bytes of every read. A window is a sweep to find something. What a finding cites is then fetched by its signature, which writes the ordinary receipt with its bytes.

`burn verify` reads each block of a window again and compares what the case relies on: the block's hash, parent and time, the counts, and the SHA-256 of the table made from the new response. Those don't depend on which provider or node version formatted the JSON, so a second provider can confirm a window. A difference is a mismatch that names what differs. `--offline` checks each table against its stored SHA-256, and the window's summary against its blocks.

### 5. What a window doesn't hold
A row is an instruction that states a transfer (ADR-031, amendment 10). SOL also moves without one: a closed token account returns its lamports, and a program can pay out of an account it owns. Each block counts the successful transactions whose SOL balances changed by more than their transfers and fee explain (`unstated`). Following one of those means fetching that transaction.

A transaction the adapter can't decode is listed by signature with the reason (`undecoded`). The rest of its block is still written, and the run ends with exit code 3.

### 6. The knowledge graph doesn't read windows by itself
A few minutes of mainnet is more transfers than the graph's whole budget (08-guardrails), and nearly all of them have nothing to do with the case. Files under `windows/` are left out when a case is indexed. A rule or a workflow that wants a window hands its tables to `buildIndex`, which reads what it's given, and takes what it found back to the case as a proposal.

An evidence query can cite a window as coverage. `CoverageRecord` gains a scope for a read that covers every account, and `windowCoverage` turns a window's settled runs into such records, so "no transfer from A to B" is complete inside a window and incomplete across a gap in it.

### 7. Responses arrive compressed
`reqwest`'s `gzip` feature is switched on. A block then takes about a fifth of its size on the wire. It brings `async-compression`, `flate2` and what they need, all MIT or Apache-2.0.

## Alternatives considered
- **Keep every response, compressed:** about an eighth of its size on disk. Fine for a minute, some 10 GB for an hour, and a case that size can't be shared. Worth adding as an option if a window itself ever has to be evidence.
- **One receipt per block in `receipts/` with no response file:** ADR-042 says a receipt has its bytes beside it, and `burn verify` rightly calls one without them incomplete.
- **Trust the node's list of blocks, or its "skipped" error:** cheaper by one read, and wrong exactly when it matters.
- **Ask for balances instead of instructions (`transactionDetails: accounts`):** half the size, but it says how balances ended up, not who paid whom.
- **One table for the whole window:** nothing could read it until it was finished, and a stopped run would leave half a file.

## Consequences
- **Easier:** shapes spread over many wallets can be looked for with no provider's index; a "no" has a scope; another tool can follow along block by block.
- **Harder:** a window is heavy to fetch and to verify. Ten minutes is 1,500 to 2,800 requests.
- **Watch:**
  - providers that meter by bytes or price `getBlock` above other calls;
  - block times are whole seconds, so a boundary in time is only as fine as a second;
  - a decoder change alters tables. The block's file names the decoder's version, and an old window then needs reading again, not a mismatch.
- **Next:** the same shape fits an EVM chain, where no block number is skipped and the parent hash does the same work (M12).
- **Amends:** ADR-020 (a new folder, `windows/`), ADR-025 (raw bytes for a window), ADR-032 (a scope of every account).
