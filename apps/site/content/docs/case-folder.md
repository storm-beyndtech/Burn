---

title: The case folder
description: A case is a folder of ordinary files. What Burn reads in it, and what it writes.
---

Any folder can be a case. Burn reads what it understands, lists the rest, and tells you what it couldn't read and where.

## A folder that works well

```tree
my-case/
  00_CASE.md            the question, and where it stands
  entities/wallets/     a note for each wallet worth a name
  observations/         what was read from the chain
  hypotheses/           what you think, for and against
  data/                 tables and lists you were given or made
  receipts/             written by Burn: every read of the chain
  transfers/            written by Burn: the transfers of each transaction
  windows/              written by Burn: every transfer in a stretch of time
  proposals/            written by the agent server: findings to review
  agent-runs.jsonl      written by the agent server: every call it made
```

You can name your own folders as you like. Burn goes by what a file holds, not by where it is. The folders Burn writes keep their names.

## What it reads

| File                                      | Becomes                                                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| [Markdown notes](/docs/notes-and-claims/) | Notes, wallets, observations, hypotheses, claims, and the links between them                           |
| [CSV tables](/docs/transfers/)            | Transfers                                                                                              |
| [Launch lists](/docs/launches/)           | Tokens and who created them                                                                            |
| Saved transactions                        | Transfers, fee payers and signers, from the node's own `getTransaction` answers in `.json` or `.jsonl` |

Everything else is still listed, opens, and can be searched.

## When a file can't be read

Burn says which file, which line and why. It never guesses and never leaves something out quietly.

## Make one

```sh
burn case init my-case
burn case show my-case
```

`show` counts what a case holds and checks every receipt against its files.

## Keep it in Git

A case is text, so Git shows what changed and who changed it. Burn doesn't need Git, and works the same without it. If you do use it, tell Git not to change line endings in `receipts/`, because a changed byte is a mismatch:

```text
receipts/** -text
```

Put that in `.gitattributes`.

## Share it

Send the folder. It holds no RPC URL and no keys. It does hold your notes, so read them first.
