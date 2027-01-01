---

title: The agent's tools
description: The twelve tools of burn-mcp, what each one answers, and what it writes.
---

## Read the case

These write nothing.

| Tool             | Answers                                                                             |
| ---------------- | ----------------------------------------------------------------------------------- |
| `case_overview`  | How many receipts, transfers, notes and proposals there are, and the time they span |
| `case_transfers` | Observed transfers in time order, each with its receipt, by address and time        |
| `case_receipts`  | The chain reads the case holds, and whether each still matches its files            |
| `case_receipt`   | One receipt with the chain's answer, in parts when it is long                       |
| `case_notes`     | The case's notes                                                                    |
| `case_note`      | One note, in parts when it is long                                                  |

## Read the chain

These need `BURN_RPC_URL`. They write receipts and transfers through the same code as `burn fetch`.

| Tool                | Answers                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------ |
| `chain_transaction` | One transaction, with its transfers                                                                    |
| `chain_history`     | The signatures of an address's transactions, newest first. It doesn't read the transactions themselves |
| `chain_account`     | An address's SOL balance and owner program now                                                         |

## Analyse

These write nothing, and only know the transfers the case holds. They say so in each answer.

| Tool                     | Answers                                                                                                                      |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `analyse_funders`        | Who sent to an address, earliest first                                                                                       |
| `analyse_common_funders` | Which wallets paid two or more of the addresses given. One of them can be an exchange, so this doesn't show common ownership |

## Propose

| Tool              | Does                                                                |
| ----------------- | ------------------------------------------------------------------- |
| `propose_finding` | Leaves one [finding](/docs/proposals/) in `proposals/` for a person |

## Take tools away

`--without` takes a group away: the agent doesn't see those tools, and a call to one is refused.

## When something fails

An endpoint that doesn't answer is an error with its reason, never an empty answer. If a call can't be logged, the agent gets an error in place of the answer.
