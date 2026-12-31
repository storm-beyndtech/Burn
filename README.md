# Burn

**An open-source workstation for on-chain investigations, where every claim shows what it rests on and anyone can check it.**

Burn opens a case folder the way an editor opens a project. The files are at the left. The money, the evidence and the work of AI agents are views of the same case, and picking a wallet in one view picks it in all of them.

![The map replays a case: money leaves two wallets and reaches twelve token creators, launch by launch](.github/readme/replay.webp)

[See Burn](https://burn.rugburn.io) · [A real case, replayed](https://rugburn.io/casefiles/kylie-2026-001/case) · [Handbook](docs/README.md) · [Run it](#run-it)

> Burn is in active development and has no signed release yet. The case below is made up, and it's in this repo, so you can open it yourself.

## One case, start to finish

Twelve tokens launch in five weeks. Each one has a different creator, and none of the creators has been seen before. Is it one crew?

### 1. Follow the money

The map puts the wallets that send money first at the left, and everyone else by how many transfers away they are. Press play and it replays the case in the order it happened, as in the clip above.

Two wallets pay for almost everything. Pick one and its whole trail lights up, while the panel at the right says what it paid, to whom, and what the case says about it.

![A wallet is picked on the map, then found again in the campaign and in the graph](.github/readme/pick.webp)

### 2. Find who stands behind the launches

The campaign view walks upstream from every creator. Each wallet behind more than one launch gets a row, with a mark for every launch it is behind, and under the rows are the transfers that put it there.

![The campaign view: WAL-001 stands behind 8 of 12 launches, and WAL-002 is set aside as a likely service](.github/readme/campaign.png)

`WAL-001` is behind eight of the twelve, two or three steps back, and always before the launch. `WAL-002` is behind two more, but it pays 42 wallets, so Burn marks it as a likely service and sets it aside. Two launches stay unlinked: one creator was paid only after its launch, and one has no funding on record.

### 3. Weigh the evidence

"One crew is behind these launches" is a hypothesis, and Burn keeps it one. The proof view shows what speaks for it, what speaks against it, and what is missing.

![The proof view: two supports are backed by transactions, one is a gap, and one observation speaks against](.github/readme/proof.png)

Two of its three supports cite transactions the case holds. The third cites one that isn't there, so it's drawn as a gap and doesn't count. The creator who was paid too late counts against.

### 4. See what the agents did

An AI agent can work on the same case through [`burn-mcp`](crates/burn-mcp/README.md). Every call it makes is logged with how long it took, what it cost and how it ended.

![The agents view: eleven calls, with one that timed out and one refused because the budget was spent](.github/readme/agents.png)

One call timed out here, and one was refused because the run's budget was spent. An agent can propose a finding, but only a person can accept it, and an accepted proposal never counts as something observed.

### 5. Keep the whole picture

The graph holds everything at once: wallets, transfers, notes, claims and the links between them.

![The graph: two clusters of wallets joined through the notes and claims of the case](.github/readme/graph.png)

## Why you can trust what it shows

- **Observed, derived and hypothesis are never mixed.** Each claim says which it is, everywhere it appears.
- **What's missing is shown.** A claim without its transaction is a gap, in red. It is never quietly dropped.
- **Chain reads can be checked again.** When Burn reads the chain it keeps the exact answer and its hash as a receipt. `burn verify` reads the chain again and says whether each receipt still holds. Anyone with a Solana endpoint can run it.
- **Your case stays yours.** A case is a folder of Markdown, CSV and JSON on your machine. Opening it changes nothing in it. The desktop app writes to a case only when you ask it to read a wallet, and never changes a file that is there.

## What works today

| Part                                                                     | State                                 |
| ------------------------------------------------------------------------ | ------------------------------------- |
| Map, graph, timeline, proof, campaign and agents views                   | Working                               |
| Files, search, command palette, and a layout you can split and rearrange | Working                               |
| Readers for Markdown, tables, JSON, code and images                      | Working                               |
| `burn fetch` and `burn verify`, on Solana                                | Working                               |
| Reading a wallet from inside the desktop app                             | Working on Windows                    |
| `burn-mcp`, for AI agents                                                | Working                               |
| Desktop app that opens case folders                                      | Working on Windows, built from source |
| Editing notes in the app, and one-click traces                           | Next                                  |
| Base, the second chain                                                   | Planned                               |
| Signed downloads                                                         | Planned                               |

The full plan is in [the milestones](docs/10-milestones.md).

## Run it

You need Node 22 and pnpm 9. The command line and the desktop app also need Rust, which `rust-toolchain.toml` pins.

**In the browser**, on a larger made-up case:

```sh
pnpm install
pnpm build
pnpm --filter @burn/web dev     # http://localhost:5173
```

**On the desktop**, on any case folder (Windows, with the MSVC build tools):

```sh
pnpm desktop:build              # apps/desktop/src-tauri/target/release/burn-desktop.exe
```

Open it, press Ctrl+O and pick [`examples/twelve-launches`](examples/twelve-launches/00_CASE.md) to follow the case above.

**On the command line**, on the real chain:

```sh
cargo run -p burn-cli -- case init my-case
cargo run -p burn-cli -- fetch --chain solana --rpc "$SOLANA_RPC_URL" --case my-case <signature or address>
cargo run -p burn-cli -- verify my-case --rpc "$SOLANA_RPC_URL"
```

The command line never prints or stores your endpoint. The desktop app keeps it in Windows' own password store, and forgets it when you say so. It is never written into a case.

## Light, if you prefer

Burn comes in three themes.

![The same map in the light theme](.github/readme/light.png)

## How it's built

- **Rust** for anything that touches evidence: [`burn-core`](crates/burn-core) holds receipts and hashes, [`burn-chain-solana`](crates/burn-chain-solana) reads the chain, and [`burn-cli`](crates/burn-cli) and [`burn-mcp`](crates/burn-mcp) are the two ways in.
- **React and strict TypeScript** for the workstation, in small packages whose import order is enforced. One index of the case feeds every view.
- **Tauri** for the desktop app. The page never learns where your folder is.
- **Checked on every pull request:** types, unit and browser tests, pictures of the components, speed budgets, contrast, and the licence of every dependency.

The decisions behind it, and what each one was weighed against, are in [`docs/adr`](docs/adr). To help build it, start with [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[Apache-2.0](LICENSE). Credits for the work Burn builds on are in [NOTICE.md](NOTICE.md).
