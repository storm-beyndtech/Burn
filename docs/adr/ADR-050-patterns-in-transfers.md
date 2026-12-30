# ADR-050: Rules read patterns off a case's transfers, as derived claims

- **Status:** accepted 2026-12-30
- **Date:** 2026-12-29
- **Deciders:** Storm (Victor Nwachukwu)

## Context
An imported EVM case (ADR-046) holds transfers, observations and statements. Nothing in it is derived, so the Inspector can say what a wallet moved and not what the movement looks like. An analyst who sees nine deposits fall from 100 ETH to 0.1 ETH works that out by hand, again for each wallet.

A rule can count that and say it the same way every time. It can also overreach: a mixer has many users, so two wallets that both use it have nothing in common by that alone.

## Decision
1. **Six rules, in the case model.** `patterns/detect.ts` is pure: transfers in, findings out, the same for the same transfers in any order. Views never compute a pattern. They ask the query API (`patterns()`), which works them out once per index, on first use, and drops them when the incremental index changes.

   | Rule | Finds | Default thresholds |
   | --- | --- | --- |
   | `fixed-size-transfers` | One size sent several times to one place in one burst. The place can be any wallet | 3 of a size, where the size is a whole number or one of the mixer's own |
   | `descending-denominations` | A burst of mixer deposits, none larger than the one before. When the balance is known, whether the counts are its largest-first split. Bursts parted only by a failed deposit that then went through read as one | 3 deposits, 2 sizes |
   | `deposit-cadence` | Deposits at a regular interval; and runs of deposits that start again after new money | 4 deposits, 75% of gaps within 12 seconds of the middle one (of two middles, the lower); 2 runs of 2 deposits, each starting within 24 hours of new money |
   | `overlapping-deposits` | Two wallets in one mixer at the same time, with something else that connects them (decision 4) | 2 deposits each, starting within 30 minutes of each other; one transfer signal, or both weak ones |
   | `inflow-forwarding` | What came in (from several senders, a bridge, an unwrap, or in one transfer) sent on | 2 senders within 24 hours for a fan-in; 90% to 110% of it out, within 24 hours of the last that came in |
   | `near-complete-outflow` | One burst out that left next to nothing | At least 95% of what was held, and under 0.1 ETH left |

   A burst ends where more than 120 seconds pass. Every threshold is in `PatternConfig`. A rule has a version, which goes up when it would answer differently for the same transfers.
2. **A finding is a derived claim with its working.** It has its rule and version, the wallets it is about, every transfer and transaction it counted, exact totals in whole units, and its gaps. It has no confidence, because no rule measures one. Its words say what moved, when (UTC) and how much, and never who.
3. **Mixers are known by address, on their own chain.** The list has Tornado Cash's router and its four ETH pools on Ethereum. A transfer is called a deposit only when its recipient is on it.
4. **A shared service links nobody.** A mixer, a wrapped coin's contract, a wallet the case calls an exchange or a settlement contract, a bridge's payout, and any wallet that paid (or was paid by) more than 10 others can't connect two wallets. Neither can a contract that paid out what it held. Three transfers can, each alone: one directly between them, one funder of both before they began, or one wallet both sent to.

   Two more signs are weaker: deposits in the same block (the same second, where the case has no blocks), and the same middle gap between deposits. Mixer tools send deposits at a set pace, so strangers who use one share a rhythm. In a simulation of unrelated wallets using the same tool at the same time, the rhythm matched every time and a block matched about half the time. With habits of their own, a block matched about three times in four and both together about one time in ten. So a rhythm alone, or a shared block alone, isn't enough. Both together are, and the finding then says that unrelated wallets can share them by chance.

   Findings are pairs. A and B, and B and C, never add up to a group of three. Two wallets stay two: no node is merged and no part or stage changes.
5. **A balance is known or it isn't.** An imported file may say that it holds a wallet's whole ledger of an asset (`complete_ledgers`), or what the wallet held at a time (`balances`). Without either, near-complete outflow isn't said, and a split is said to be unchecked. A ledger that goes below zero isn't complete, whatever the file says.
6. **What isn't counted is said.** Transfers with no exact time, with no transaction, or that the index can't tell apart (ADR-032) are left out of every rule and counted in the finding's gaps. Dust, and transfers to or from a lookalike, are left out as ADR-046 leaves them out of money.
7. **A failed transaction moved nothing.** An imported event marked `failed` goes on its sender's note (`failed_transfers`), which makes no transfer, no wallet and no transaction. The rules read it for one thing: a gap in a run of deposits that a failed one explains.
8. **EVM chains only.** The rules were worked out on an Ethereum trace. On Solana a transfer can also be rent, a closed account or a wrapped coin's own account, which these rules don't know, so a Solana case shows what it showed before.

## Alternatives considered
- **Write the findings into the case as claim blocks.** They would go stale with the next import, and read as the analyst's words.
- **A node and edges per finding.** Every view would then have to tell them from the case's own claims, and the graph would grow with each rule.
- **Work them out in the Inspector.** AGENTS.md rules it out, and the map would soon want the same answer.
- **Report every pair of overlapping depositors.** On a busy day that is every user of the mixer.

## Consequences
- **Easier:** a new rule is one function and one test, and every view can ask for its findings.
- **Harder:** the thresholds are judgements. Changing one is a new version of its rule.
- **To watch:** the first question asked of a new index pays for all six rules: about 25ms on a real trace of 461 transfers, and 0.4s on 20,000 made-up transfers where a third are deposits. If a real case gets there, the case's worker can work them out before the page asks. The mixer list needs an entry for each new mixer or chain.
- **Amends:** ADR-046 (what a flow file may say of a transfer, a failed transaction and a balance).
