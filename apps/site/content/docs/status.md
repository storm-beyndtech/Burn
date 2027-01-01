---

title: Status
description: What works, what doesn't yet, and what comes next. No dates, because we would rather be right than early.
---

Burn is in active development. The parts below are used on real cases. The file formats can still change before the first signed release, and a change will be noted in the [build log](/build-log/).

## Works

| Part                                 | Know this                                                 |
| ------------------------------------ | --------------------------------------------------------- |
| The six views                        | Tested on cases with thousands of wallets                 |
| Files and search                     | Reads Markdown, tables, JSON, code, pictures and PDF      |
| Desktop app                          | Run on Windows only. Not signed                           |
| Reading a wallet in the app          | Solana. The URL is remembered on Windows only             |
| `burn fetch`, `burn verify`, windows | Solana                                                    |
| `burn-mcp`                           | Any client that speaks MCP over standard input and output |

## Not yet

| Part                                        | Until then                                                  |
| ------------------------------------------- | ----------------------------------------------------------- |
| Editing notes in the app                    | Use any editor beside it                                    |
| Accepting a proposal in the app             | Write what you accept as a note                             |
| Running `burn verify` from the app          | Run it in a terminal                                        |
| One-click traces to a wallet's first funder | Go back with `--before`, or read a [window](/docs/windows/) |
| Opening your own folder in the browser      | Use the desktop app                                         |
| Signed downloads                            | Build from source                                           |

## Next

1. Editing notes in the app
2. One-click traces
3. Base, the second chain
4. Signed downloads

The full plan is in [the milestones](repo:docs/10-milestones.md).
