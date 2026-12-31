---

title: Every transfer between two moments
description: When you know when something happened but not who did it, read the whole chain for a few minutes.
---

```sh
burn fetch --chain solana --rpc "$SOLANA_RPC_URL" --case my-case \
  --from 2026-12-18T20:21:33Z --to 2026-12-18T20:23:00Z
```

Burn reads every block from the first moment up to, but not including, the second. You can give slots instead of times.

## What it costs

Four to seven minutes of Solana mainnet is about 1000 blocks, and 1 to 3 GB of download. Each block is a request to your endpoint. So a run stops after 1000 blocks unless you change `--max-blocks`. Run the same command again to carry on from where it stopped.

`--parallel` reads up to 16 blocks at once. The default is 4.

## What you get

```text
windows/mainnet-beta-483134776-483134990/
  window.json            what was asked, what was read, and the gaps
  blocks/<slot>.csv      the block's transfers
  blocks/<slot>.json     the block's hash, time and counts
```

The answers themselves aren't kept, because they would be gigabytes. When you find something that matters, fetch that transaction by its signature. That writes an ordinary receipt.

## Can you trust a "no"?

Only for slots that are settled. Each slot is one of three things:

| State    | Means                                                   |
| -------- | ------------------------------------------------------- |
| Read     | The block was read                                      |
| Skipped  | A later block shows that nothing was built in this slot |
| Not read | Everything else, with the reason                        |

A slot that isn't proved empty is a gap, and the run ends with exit code 3. `burn verify` reads each block of a window again, so a second provider can confirm it.

## Who paid a new wallet first?

[Funding Topology](https://github.com/BeyndtechArc/funding-topology), a separate program, works that out from a window. `burn-mcp propose-links` then takes its links into the case as [proposals](/docs/proposals/), after reading each payment from the chain again.
