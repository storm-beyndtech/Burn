---

title: How Burn is built
description: One core that touches evidence, one index that every view reads, and rules the build enforces.
---

## The parts

| Part                                                        | Does                                                       |
| ----------------------------------------------------------- | ---------------------------------------------------------- |
| [`crates/burn-core`](repo:crates/burn-core)                 | Receipts, hashes and the case folder                       |
| [`crates/burn-chain-solana`](repo:crates/burn-chain-solana) | Reads Solana, and turns answers into transfers             |
| [`crates/burn-cli`](repo:crates/burn-cli)                   | The `burn` command                                         |
| [`crates/burn-mcp`](repo:crates/burn-mcp)                   | The agent server                                           |
| [`packages/case-model`](repo:packages/case-model)           | Reads a case folder into one index                         |
| [`packages/viz`](repo:packages/viz)                         | The map, graph, timeline, campaign, proof and agents views |
| [`packages/viewers`](repo:packages/viewers)                 | Notes, tables, receipts, code and pictures                 |
| [`packages/shell`](repo:packages/shell)                     | The window: layout, files, search, commands                |
| [`apps/desktop`](repo:apps/desktop)                         | The desktop app, on Tauri                                  |

## Rust touches the evidence

Everything that reads the chain, hashes an answer or writes a receipt is in Rust, and there is one copy of it. The desktop app, the command line and the agent server all call the same code. So a receipt is the same whoever made it.

## One index

A case is read once into an index of wallets, transactions, notes, claims and links. Every view is a drawing of that index. A view never works out a fact of its own, which is why two views can't disagree about one wallet.

The index can always be built again from the files. It is never the only place something is kept.

## The page never learns where your case is

The desktop app's window is a web page. It asks the Rust side for a file by its name in the case, and can't ask for anything outside it. It is never told the folder's place on your disk, and never sees your RPC URL again after you give it.

## Why things are as they are

Each large decision has a record of what was chosen and what it was weighed against. They are in [`docs/adr`](repo:docs/adr). Good ones to start with:

- [Receipts and the Rust core](repo:docs/adr/ADR-025-rust-core-receipts-chain-adapters.md)
- [What Burn reads in a case folder](repo:docs/adr/ADR-031-case-folder-conventions-and-graph-semantics.md)
- [Launches and the campaign view](repo:docs/adr/ADR-045-launches-and-the-crew-view.md)
- [Agents through MCP](repo:docs/adr/ADR-026-agent-harness-mcp.md)
- [Reading the chain in the app](repo:docs/adr/ADR-058-reading-the-chain-in-the-app.md)

## What is checked on every change

Types, unit tests, tests in a real browser, pictures of the components, speed limits on a large case, contrast in all three themes, a scan for secrets, and the licence of every dependency.
