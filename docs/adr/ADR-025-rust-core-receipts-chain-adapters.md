# ADR-025: A Rust core that turns chain data into verifiable receipts

- **Status:** accepted 2026-12-08
- **Date:** 2026-12-08
- **Deciders:** Storm (Victor Nwachukwu)

## Context
The landing promises that Burn "makes on-chain investigations reproducible, giving the public a way to verify findings against the original records". Nothing in the current plan can keep that promise. `CaseSource` reads fixtures, a folder or the Rugburn API (ADR-022). No part of Burn talks to a chain, so a reader can't re-check a receipt against the chain it came from. Pro investigators spend most of their manual hours fetching, decoding and cross-checking chain data, which is exactly the work Burn should automate. The project also needs a core that reads as serious systems work to contributors and grant reviewers. The desktop app is already Tauri (ADR-012), so Rust is already in the stack.

## Decision
- Add a Cargo workspace beside the pnpm workspace:

  | Crate | Owns |
  |---|---|
  | `crates/burn-core` | Receipt model, canonical encoding and hashing, the `ChainAdapter` trait, the case-folder writer, verification |
  | `crates/burn-chain-solana` | Solana adapter over JSON-RPC (first) |
  | `crates/burn-chain-evm` | EVM adapter (second chain: Base, ADR-028) |
  | `crates/burn-cli` | The `burn` binary: `burn fetch`, `burn verify`, `burn case` |

- **A receipt** records `chain`, `cluster or chain id`, `method`, `params`, `commitment or finality`, `slot or block (number and hash)`, `fetched_at`, the raw response stored as fetched, and `sha256` of a **canonical normalised form**. Raw JSON from an RPC isn't byte-stable across providers (field order, encodings), so verification compares the canonical form. The raw bytes are kept for audit.
- **`burn verify <case>`** re-fetches every receipt and reports `match`, `mismatch` (with a diff) or `unavailable` (pruned history, provider gap) for each one. `unavailable` is shown as a gap, never as a pass. That's the evidence discipline of 01-vision, applied to the chain.
- **The `ChainAdapter` trait is designed against two chains from the start**: Solana and one EVM chain, even though only Solana ships first. Shared concepts (account or address, transaction, transfer, program or contract call, block anchor) live in core. Chain-specific detail stays in the adapter, behind typed extension fields.
- **Rust and TypeScript share a contract, not code.** The case-folder format (ADR-020, ADR-021) is defined by a JSON Schema checked into the repo. Rust (serde) and TypeScript (zod, ADR-013) are both tested against it. `case-model` stays the knowledge graph and never calls a chain.
- **Dependencies:** the official Solana RPC client crates, `alloy` for EVM, `tokio`, `reqwest`, `serde`, `sha2`. Each one must be MIT, ISC, Apache-2.0 or BSD, pinned exactly, and get an intake note. Check versions at intake, not in this ADR.
- **Data cost:** all fetches go through a local content-addressed cache keyed by receipt, so re-runs and verification don't pay twice. Investigators can bring their own RPC endpoint. Burn never ships or embeds a provider key.

## Alternatives considered
- **Go:** fine for services, but a second systems language next to Tauri's Rust. The main Solana and EVM client libraries are Rust-first.
- **TypeScript only:** no native core for the desktop. Weaker as a "serious engine" signal, and verification would run on the UI's stack.
- **Rely on the Rugburn API for data:** fast to build, but then a reader verifies against Rugburn rather than the chain. That breaks the core promise.
- **An indexer or database first:** expensive to run and host. Receipts plus a local cache cover investigation scale without infrastructure.

## Consequences
- **Easier:** a one-command public demo (`burn verify` on KYLIE). A crate contributors can work on without touching the UI. The same core serves the CLI, the desktop app and the agent harness (ADR-026).
- **Harder:** two toolchains in CI (Rust and Node 22), a schema contract that has to stay in sync, and RPC rate limits and history retention that differ by provider.
- **To watch:**
  - The second chain is Base ([ADR-028](ADR-028-second-chain-base.md)), decided 2026-12-08; the benchmark at the start of M12 confirms it against stated thresholds instead of choosing it.
  - The KYLIE bundle needs Storm's publication approval before `burn verify` runs on it in public.
  - 02-architecture's layer ladder needs a row for the Rust crates (outside the TS ladder, joined only through the schema and Tauri commands).
