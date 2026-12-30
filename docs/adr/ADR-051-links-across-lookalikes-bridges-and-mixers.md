# ADR-051: Lookalikes are set aside first, and money is joined across a bridge or a mixer only by what is on record

- **Status:** accepted 2026-12-30
- **Date:** 2026-12-29
- **Deciders:** Storm (Victor Nwachukwu)

## Context
The six rules of ADR-050 read behaviour: sizes, timing, forwarding. A script can randomise all three. Three other things last longer, because someone needs them to work.

- **A lookalike** has to copy an address and has to come soon after a payment. Every other rule goes wrong when it reads one as money. It goes just as wrong the other way: a trace that sets a working wallet aside as a lookalike has lost the money it follows.
- **A bridge** has to know which payout belongs to which deposit. Its record says so: an id on both sides, or a memo.
- **A mixer** hides which deposit paid for which withdrawal. It doesn't hide the wallet it paid, and that wallet's other transfers are in the open.

## Decision
1. **Three rules, beside the six.** They are derived claims with a rule, a version, cited transactions and gaps, under the same terms as ADR-050. They also read Solana, where the case has something for them.

   | Rule | Finds |
   | --- | --- |
   | `lookalike-transfers` | Transfers with a near-copy of an address the wallet had just dealt with. It runs first, and no other rule sees what it sets aside |
   | `bridge-crossing` | Money into a bridge or swap service and out of it, joined by the service's record, or left unmatched with the reason |
   | `mixer-both-sides` | A wallet a mixer paid that also paid into it, or that a wallet on the paying side paid directly |

2. **A transfer is set aside only when it could not have paid anyone.** All of these have to hold:
   - The address is a near-copy of one the wallet really dealt with: seven hex characters with at least three at each end, or five base58 characters with at least three at the start and one at the end.
   - That real transfer came first, at most seven days before.
   - The wallet had not dealt with the near-copy itself.
   - The transfer is a speck that came in (at most 0.001 ETH or SOL, 0.01 of a dollar token), a transfer of nothing, or an unknown token in exactly the figure just paid.

   **Money a wallet sent to a near-copy is always money.** A victim's payment to a lookalike is the last thing a trace should lose, so the finding points at it. A token the rules know by its contract is never taken for a made-up one.
3. **What a case marks stays marked, and money sent to a marked address counts.** ADR-046 already says so of the views. ADR-050's rules left it out, and no longer do. A marked transfer larger than dust is pointed at.
4. **A finding says why.** It writes both addresses out in full, because two that copy each other read the same when shortened. A finding can carry a note for one of its wallets or transactions (`notes`): a lookalike's page says which address it copies, and a deposit's page says which payout is its own.
5. **A crossing is joined by a record and by nothing else.** A payout whose memo carries the deposit's hash (`OUT:` or `REFUND:`, as THORChain writes them), or one id on both sides (a CCTP nonce, an order, a request). A near time or amount joins nothing and isn't offered as a guess.
   - One id on several transfers of a side pairs none of them.
   - Records that contradict each other join nothing: a payout to another address than the deposit asked for, or one more than five minutes before its deposit. Both sides say what disagrees.
   - Every deposit or arrival left over is a finding too, with the address its memo names.
6. **A case file may hold the record.** A transfer can carry `bridge`: the service, the side (`in` or `out`), its `id`, its `memo`, and `other`, the transaction on the far side. `other` is for a chain a case can't hold, such as Bitcoin. It is no transfer and no node. It has to match like any other record, and the finding says it is as the case states it.
7. **A bridge links nobody.** Two wallets paid by one vault, or paying one, have nothing in common by that. This adds to ADR-050, decision 4.
8. **A mixer's two sides are joined by wallets, never by amounts.** Three variants, from the strongest:
   - `same wallet`: it was paid out to and it paid in.
   - `paid by a depositor`: a wallet that paid in also paid it directly.
   - `paid by a depositor's funder`: a wallet that funded others before they paid in also paid it directly. It is said only when the case shows a few senders covering nearly all that wallet paid out. Without that it may be an exchange, which pays everyone.

   Each says that anyone can have a mixer pay any wallet, and that it doesn't show which deposit paid for a withdrawal. The largest payment out of a pool in a transaction is the withdrawal, and a smaller one beside it is the fee.
9. **Privacy Cash is on the mixer list, on Solana.** Its account is the one its published program derives from the seed `tree_token`. It takes any amount.

## Alternatives considered
- **Hide lookalikes and say nothing.** Then nobody can check the filter, and a wrong one is invisible.
- **Set aside everything a near-copy touches.** It is simpler, and it hides the payment a fooled wallet made.
- **Offer the nearest payout by time and amount.** On a busy bridge several fit, and a reader remembers the suggestion and not the doubt.
- **Add Bitcoin as a chain.** Its transactions have many inputs and outputs and no one sender, so it is a model of its own.
- **Match mixer amounts by adding deposits up.** Many sums fit, and most are wrong.

## Consequences
- **Easier:** the six rules read cleaner money, and a case can say that a crossing is matched instead of a person remembering it.
- **Harder:** the source has to write the record down. Burn has no live lookup, so a crossing nobody recorded is unmatched.
- **Not read:** a lookalike whose real address isn't in the case, unless the case marks it. A made-up token that a file names only by its ticker. A memo inside a saved Solana transaction, which has to be in a table's column. A token's transfer in a Solana table, so a CCTP burn there. A Privacy Cash withdrawal in a saved transaction, which states no transfer.
- **To watch:** the filter compares every wallet with others that start the same way. On the synthetic desk of 99,000 Solana transfers the first question takes about 80ms, where it took none before.
- **Amends:** ADR-046 (what a flow file and a transfer table may say of a bridge) and ADR-050 (money to a marked lookalike counts, and what links nobody).
