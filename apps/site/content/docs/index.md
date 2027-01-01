---

title: What Burn is
description: Burn is an open-source workstation for on-chain investigations. Every claim shows what it rests on, and anyone can check it.
---

Burn opens a case folder the way an editor opens a project. The files are at the left. The money, the evidence and the work of AI agents are views of the same case, and picking a wallet in one view picks it in all of them.

It is for people who trace money on Solana and have to show their work: investigators, security researchers, journalists, and teams that lost funds.

## What makes it different

- **The proof travels with the case.** When Burn reads the chain, it keeps the exact answer and its hash as a [receipt](/docs/receipts/). Whoever you hand the case to can run [`burn verify`](/docs/verify/) and see whether each receipt still holds, on any provider.
- **What is known and what is suspected stay apart.** Everything is [observed, derived or a hypothesis](/docs/tiers/), and says so everywhere it appears.
- **What is missing is shown.** A claim whose transaction isn't in the case is a gap, in red. It is never quietly dropped.
- **Your case is a folder.** Markdown, CSV and JSON on your computer. No account, and no server of ours in between.

## Where to start

:::cards

- [Install Burn](/docs/install/) The desktop app and the command line, built from source for now.
- [Open the example case](/docs/first-case/) Twelve made-up token launches. Is it one crew?
- [Read a real wallet](/docs/read-a-wallet/) With an RPC URL of your own.
- [Work in a terminal](/docs/cli/) Read the chain and check a case with the burn command.
- [Put an agent on a case](/docs/agents/) Any agent that speaks MCP, within limits you set.
- [Check someone's case](/docs/verify/) One command says whether each receipt still holds.

:::

## What you can do today

| Part                                                                     | State              |
| ------------------------------------------------------------------------ | ------------------ |
| Map, graph, timeline, campaign, proof and agents views                   | Working            |
| Files, search, command palette, and a layout you can split and rearrange | Working            |
| Reading a wallet from inside the desktop app                             | Working on Windows |
| `burn fetch` and `burn verify`, on Solana                                | Working            |
| `burn-mcp`, for AI agents                                                | Working            |
| Editing notes in the app                                                 | Next               |
| Base, the second chain                                                   | Planned            |
| Signed downloads                                                         | Planned            |

[Status](/docs/status/) has the longer list, with what each part doesn't do yet.
