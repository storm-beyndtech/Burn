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
- **Dependencies:** the official Solana RPC client crates, `alloy` for EVM, `tokio`, `reqwest`, `serde`, `sha2`. Each one must be MIT, ISC, Apache-2.0 or BSD (or Unicode-3.0, added by ADR-041), pinned exactly, and get an intake note. Check versions at intake, not in this ADR.
- **Data cost:** fetches go through a local content-addressed cache keyed by receipt, so re-runs don't pay twice. Verification never answers from it (amended below). Investigators can bring their own RPC endpoint. Burn never ships or embeds a provider key.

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

## Amended (Storm, 2026-12-18)
A verification answered from the cache would only compare the cache with itself. These rules settle what `burn verify` checks:

1. **Verification reads the chain again.** `burn verify <case>` bypasses every cached response; within one run it sends an identical request once. The cache serves `burn fetch` and re-runs, never a verification. Earlier receipts are kept: a provider timing out never rewrites what was observed.
2. **Offline is its own result.** `burn verify <case> --offline` checks the stored raw bytes against their digests and canonical form with no network, and reports the chain comparison as `not requested`. A live failure never falls back to an offline pass.
3. **Each question gets its own answer.** Are these the stored bytes (`match`, `mismatch`, `missing`)? Does a new read agree (`match`, `mismatch`, `unavailable`, `not requested`)? What did the source cover (BW-05-14)? They are reported side by side, never rolled into one verdict or badge.
4. **Exit codes:** `1` the run itself failed, `2` a mismatch, `3` a requested check couldn't complete, `0` every requested check was met. A mismatch outranks an incomplete check. `--json` lists every outcome.
5. **Comparison rules are versioned per RPC method.** The canonical form ignores transport ids and incidental formatting, and keeps array order, null versus absent, errors, account keys, balances and instruction positions; large integers are parsed without loss. A difference no rule names is a mismatch, never allowed through to get a match. Two matching reads from one provider aren't independent, and a matching RPC response isn't proof of consensus.
6. **A read that can legitimately change isn't a mismatch.** An immutable read (a finalized transaction, a block at a slot, a history page pinned to a signature) is compared under rule 5. A read that answers for the moment it was asked (the chain head, account state, the newest page of an address's history) can change without anything being wrong, and a standard RPC node can't answer it as it was. When its answer has changed and the past state can't be reconstructed, it's reported `unavailable` with the reason, never a false `mismatch`; an identical answer still matches. A new discovery scan is a new read, not a verification of the old one. (This is point 5 of the M4 review's verification contract, which the summary above left out; added 2026-12-18. `burn verify` names these rules `burn-compare/1`.)
