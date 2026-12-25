# Burn Workstation

**Burn is the open-source, verifiable forensics workstation and agent harness for Solana.**

Think **Cursor + Git for on-chain investigations**: humans and AI agents trace through one typed knowledge graph, and anyone can independently re-check every claim against the chain with `burn verify`.

- **Live preview:** [burn.rugburn.io](https://burn.rugburn.io)
- **Public KYLIE replay:** [rugburn.io/casefiles/kylie-2026-001/case](https://rugburn.io/casefiles/kylie-2026-001/case)
- **Handbook & ADRs:** [docs/README.md](docs/README.md)
- **License:** Apache-2.0

---

## Why Burn Exists

On-chain investigations today split into two broken extremes: closed enterprise dashboards that sell "trust-me" labels behind six-figure contracts, and static social posts or PDFs that nobody can programmatically re-verify. Meanwhile, naive AI sleuth wrappers hallucinate wallet links or get prompt-injected by attacker-controlled on-chain metadata.

Burn fixes this at the **protocol-of-evidence layer**:

1. **Canonical hashed receipts (`burn-core`, `burn-chain-solana`):** Every chain read is stored alongside its canonical digest and raw response bytes in `receipts/`, and decoded transfers are written to `transfers/`.
2. **Independent re-verification (`burn verify`):** Anyone with a Solana JSON-RPC endpoint can verify both local file integrity and live on-chain agreement. Missing or unreachable reads are reported explicitly as gaps, never hidden as passes.
3. **One typed knowledge graph:** Notes, wallets, transactions, receipts, observations, and claims live in one index. Every view (operation map, graph, timeline, Inspector, and upcoming MCP agent runs) reads the same source of truth with strict evidence tiers (`observed`, `derived`, `hypothesis`).
4. **Agent harness ready (ADR-026):** Designed so human analysts and budgeted, tier-limited MCP agents (`crates/burn-mcp`, M10) trace inside the same reviewable case bundle with untrusted on-chain strings isolated.

---

## What Is Shipped Today (M1 to M9 Part 1)

This repository is an active Rust + TypeScript monorepo (15 merged PRs through Milestone 9 part 1):

- **Rust workspace (`crates/`, edition 2024, `unsafe_code = "forbid"`):**
  - `crates/burn-core`: canonical receipt schema, digest hashing, and bundle integrity verification.
  - `crates/burn-chain-solana`: Solana JSON-RPC adapter with genesis-hash cluster checks, finality controls, and transfer table extraction.
  - `crates/burn-cli`: `burn` CLI (`burn case init`, `burn case show`, `burn fetch`, `burn verify`).
- **Workstation app & packages (`apps/`, `packages/`):**
  - React 19, strict TypeScript, Vite, pnpm/Turborepo workspace with `case-model`, `sources`, `viz`, `viewers`, `shell`, `tokens`, `themes`, `ui`, and Storybook 10 `apps/workshop`.
  - Fluid dockview workspace, synchronized operation map, knowledge graph, timeline, Inspector with tiered claims, and fixture-backed CI guardrails.

---

## 3-Command CLI Quickstart (`burn verify`)

Requires Rust (`rust-toolchain.toml`). Build and run the CLI directly from the workspace:

```sh
# 1. Initialize a new case folder (creates receipts/ and transfers/)
cargo run -p burn-cli -- case init ./demo-case

# 2. Fetch a Solana transaction or address into canonical receipts (BYO RPC; Burn never logs your URL)
cargo run -p burn-cli -- fetch --chain solana --rpc "$SOLANA_RPC_URL" --case ./demo-case <signature|address>

# 3. Independently verify stored digests and live on-chain agreement (or pass --offline)
cargo run -p burn-cli -- verify ./demo-case --rpc "$SOLANA_RPC_URL"
```

Exit codes: `0` all checks met, `1` run failed, `2` digest or chain mismatch, `3` incomplete check (unavailable/timeout; mismatch outranks incomplete). Run `cargo run -p burn-cli -- --help` for full options.

---

## Workstation App Setup

Use Node 22 and pnpm 9 (`package.json` pins the exact pnpm version):

```sh
pnpm i
pnpm check
pnpm build
pnpm dev
```

The development workstation runs at <http://localhost:5173>. Run `pnpm check:rust` to run `cargo fmt --check`, `cargo clippy`, and `cargo test --locked`.

---

## Open-Core Model: Burn OSS vs Burn Cloud

Burn follows an open-core boundary so the verification standard stays permanently open and trustworthy:

- **Open-Source (Apache-2.0, this repository):** `burn-core`, `burn-chain-solana`, `burn-cli` (`burn verify`), the local single-analyst workstation, the case format schema, and the local MCP harness specification. Free forever with BYO RPC.
- **Commercial (Burn Cloud by Rugburn, separate private services):** Hosted high-throughput Solana archive RPC and historical backfill indexing, proprietary Rugburn entity labels and cluster heuristics, managed continuous agent monitoring, multi-analyst team workspaces, and custom Incident Response (IR) forensics sprints.

---

## Contributing & Governance

See [CONTRIBUTING.md](CONTRIBUTING.md), [docs/README.md](docs/README.md), and [NOTICE.md](NOTICE.md). Every runtime dependency is license-checked in CI (Apache-2.0, MIT, ISC, BSD, Unicode-3.0, or Unlicense).
