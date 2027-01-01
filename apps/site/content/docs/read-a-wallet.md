---

title: Read a wallet
description: Give Burn a Solana address and an RPC URL. It reads the wallet's latest transactions into a case, with a receipt for each read.
---

## Read it

:::tabs
::tab Desktop app

1. Press Ctrl+N, or the plus beside the case's title. "Read a wallet" opens in a tab.
2. Paste your [RPC URL](/docs/rpc-urls/). Burn checks which network it serves before it reads anything.
3. Paste a wallet address or a transaction signature.
4. Choose how many of its latest transactions to read.
5. Choose where they go: a new case, or the one that is open.
6. Press Read.

Nothing touches the network until you press Read. While it runs, Burn counts the transactions it has read. If you stop it, what was read is kept.

> [!note] What couldn't be read is listed before the case opens. That is a gap in your case, not an empty result.

New cases go in a folder called `Burn` in your user folder. They don't go in Documents, because Windows often keeps that in OneDrive and the case would be uploaded without anyone saying so.

::tab Terminal

```sh
burn case init my-case
burn fetch --chain solana --rpc "$SOLANA_RPC_URL" --case my-case <address or signature>
```

Without `--limit`, an address gets its latest 20 transactions. The most you can ask for at once is 1000. To go further back, pass the oldest signature you have:

```sh
burn fetch --chain solana --rpc "$SOLANA_RPC_URL" --case my-case --limit 200 --before <signature> <address>
```

:::

The app and the command line use the same code, so the case is the same either way.

## What you get

| Folder       | What is in it                                                                       |
| ------------ | ----------------------------------------------------------------------------------- |
| `receipts/`  | One [receipt](/docs/receipts/) per read, with the endpoint's exact answer beside it |
| `transfers/` | One table per transaction, with every transfer it states                            |

## What you don't get

- **The whole history.** You get as many transactions as you asked for, newest first. The first payment a new wallet received is often further back.
- **Every movement of SOL.** A program can move SOL with no transfer instruction. Burn doesn't draw a transfer the transaction doesn't state.
- **Who owns the wallet.** The chain doesn't say, and Burn doesn't guess.

## Next

Follow the wallet on the [map](/docs/map/), write down what you find as [notes and claims](/docs/notes-and-claims/), then [check the case](/docs/verify/).
