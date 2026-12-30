# ADR-045: The index reads launches, and the campaign view looks upstream

- **Status:** accepted 2026-12-22, amended 2026-12-30
- **Date:** 2026-12-22
- **Deciders:** Storm (Victor Nwachukwu)

## Context
The campaign view asks one question no other view answers: **is it the same crew again?** Two things stood in the way.

**The index had no launches.** ADR-031 lists what the graph reads: notes and transfer tables. A launch list (`desk_coins.json` in the launch-desk fixture) was ignored, so there were no token nodes at all. Token transfers are skipped too, because a table doesn't give the token's decimals.

**A crew's wallets don't have to come back.** The first sketch joined a wallet seen in the same place in two launches. A crew that uses a fresh creator, paid by a fresh funder, for every launch leaves nothing to join there. What can repeat is the wallet further upstream that pays for them. The launch desk reuses its creators, so it hides this.

**What others do.** From a search summary, not from using the tools: the Solana scanners it found mostly check one token at a time. PAOHvis draws the same actors across groups over time, as rows, columns and joined dots. Threat-intelligence teams warn that shared or common infrastructure misleads, and grade each link.

## Decision
1. **The graph reads launch lists.** In a `.json` file, a list at any depth whose items have a `mint` and a `creator` (or `creator_or_fee_payer`) gives, for each item, a `token` node and one new edge, `launches`, from the creator's wallet to the token.
   - The edge is observed, confidence 1, with the item's `signature` and its time (`created` or `block_time`). With no launch time it is undated; another time in the row is never used for it.
   - A creator given as a record id (`WAL-005`) resolves as a link does. Any other word is reported, never made into a creator.
   - The edge's `role` says `creator` or `creator-or-fee-payer`, as the list does: a fee payer isn't always the creator.
2. **The view looks upstream.** Rows are launches in time. Columns are wallets behind more than one of them, up to three steps back by dated funds before the launch. Each mark carries its number of steps, and selecting it shows the path in the map.
3. **A link is derived, never "same owner".** The view says "one wallet stands behind 8 of 12 launches", with the transfers that say so.
4. **A likely service is set aside, not hidden.** A wallet that pays many wallets in the case is dimmed with its count, and the analyst decides. The case only sees its own transfers, so a low count doesn't clear a wallet.
5. **What the case can't show is said.** A launch whose creator has no funding on record reads "no funding on record", which differs from "nothing shared".

Buyers, promoters and exits stay out until the case holds token trades and off-chain posts.

## Amendment, 2026-12-30: a row for each wallet
Decision 2 drew launches as rows and wallets as columns. On cases with a hundred launches that was a long, mostly empty grid with the answer spread across it, and Storm called it weak and messy. A new layout was approved from a sketch:

- **One row for each wallet behind more than one launch**, with a mark for each launch, first to last. The nearer the wallet is to the creator, the taller the mark.
- **Under the rows, the open wallet's launches**, and the transfers from it down to the launch picked. The first wallet is open from the start.
- **The launches that share nothing are one row**, with the reasons counted. It opens like the others, so what decision 5 says about each launch can still be read.
- **Grey at rest.** Ember marks only the open wallet.
- **Few words, and the height is the analyst's** (BW-06-61). The first rows show, and a button brings the rest. What is left out or can't be checked is one line under the rows, there only when it is true. The line between the halves can be dragged.

What is claimed, the reach, what counts as a service and the analyst's word over it don't change, and neither does the projection.

## Alternatives considered
- **Joining only wallets that come back in person:** empty for any crew that changes wallets.
- **Grouping launches by a similarity score:** hides why, and can't be checked by hand.
- **A preset of the graph:** it can show the shared wallet, but not which launches, in what order, or which have none.

## Consequences
- **Easier:** repeat crews can be read in one picture, and token nodes also serve pivots (M11).
- **Harder:** one more edge kind for the Rust core to read when it indexes a case. The case-format schema (ADR-029) doesn't change: it covers the JSON files Burn writes, and a launch list is read as found, like a transfer table.
- **To watch:** a shared exchange or service is the likeliest false link. The crew fixture has one.
- **Amends:** ADR-031 ("What the graph reads in a case folder").

BW-06-32 is the first of four tickets: the launch lists. The crew projection, the campaign view and its tab in the app follow it.

## Sources
- [PAOHvis](https://www.hcil.umd.edu/paovis/) and [its comparison with UpSet](https://aviz.fr/Research/PaohvisUpset)
- [Trend Micro on attribution](https://www.trendmicro.com/vinfo/hk/security/news/cybercrime-and-digital-threats/threat-attribution-framework-how-trendai-applies-structure-over-speculation)
- [Raphael Sentinel's funding clusters](https://raphael-sentinel.gitbook.io/raphael-sentinel/whitepaper/cluster-detection)
