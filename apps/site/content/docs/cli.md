---

title: The burn command
description: Read the chain into a case, and check a case against the chain.
---

## Commands

| Command                | Does                                                                   |
| ---------------------- | ---------------------------------------------------------------------- |
| `burn case init <dir>` | Makes a case folder                                                    |
| `burn case show <dir>` | Counts what a case holds, and checks its receipts against their files  |
| `burn fetch`           | Reads a transaction, an address, or every transfer between two moments |
| `burn verify <case>`   | Reads every receipt again and says whether it still holds              |

`burn <command> --help` has every option.

## Fetch

```sh
burn fetch --chain solana --rpc <url> --case <dir> <signature or address>
```

A signature gets that transaction. An address gets its account and its latest transactions, newest first.

| Option                 | Default           | Means                                                     |
| ---------------------- | ----------------- | --------------------------------------------------------- |
| `--chain solana`       |                   | The chain. Solana is the only one so far                  |
| `--rpc <url>`          |                   | [Your endpoint](/docs/rpc-urls/). Never printed or stored |
| `--case <dir>`         | this folder       | Where to write                                            |
| `--limit <n>`          | 20                | How many transactions of an address, 1 to 1000            |
| `--before <signature>` |                   | Start after this transaction, to go further back          |
| `--finality <level>`   | `finalized`       | Or `confirmed`                                            |
| `--network <name>`     | from the endpoint | `mainnet-beta`, `devnet` or `testnet`                     |
| `--no-cache`           |                   | Read everything from the endpoint                         |

To read all the transfers between two moments, see [windows](/docs/windows/).

## The cache

Answers that can't change are kept on your computer, so running a command again costs nothing for what you already have. The cache is in your system's cache folder, under `burn`. Set `BURN_CACHE` to put it elsewhere. `burn verify` never uses it.

## Exit codes

| Code | Means                                                                        |
| ---- | ---------------------------------------------------------------------------- |
| 0    | Everything you asked for was done                                            |
| 1    | The run failed: bad arguments, a folder it can't write, or an invalid answer |
| 2    | A mismatch                                                                   |
| 3    | Something couldn't be read. The rest was done, and the gap is listed         |

A script should treat 3 as "not finished", never as "nothing there".

## Verify

See [Check a case](/docs/verify/).
