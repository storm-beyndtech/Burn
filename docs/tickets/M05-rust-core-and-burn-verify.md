# M05 · Rust core and burn verify

Cargo workspace, receipts and canonical hashing, the ChainAdapter trait, the receipt cache, the Solana adapter, the case-folder writer, and the `burn fetch` and `burn verify` commands, ending with a verify run on the approved public KYLIE subset (ADR-025).

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-05-01 · Cargo workspace and CI

- **Goal:** A Cargo workspace beside the pnpm workspace, with `crates/burn-core` empty, a pinned stable toolchain, licence checks and a CI job.
- **Files touched:** `Cargo.toml`, `Cargo.lock`, `rust-toolchain.toml`, `deny.toml`, `crates/burn-core/{Cargo.toml,src/lib.rs}`, `.github/workflows/ci.yml`, `package.json` (script `check:rust`)
- **Depends on:** M4
- **Acceptance:** `cargo fmt --check`, `cargo clippy -- -D warnings` and `cargo test` run in CI; `cargo deny` fails any licence outside MIT, ISC, Apache-2.0 or BSD; `pnpm check:rust` runs the same three locally. Plus the Definition of Done.
- **Out of scope:** Any chain code
- **Estimate:** S

### BW-05-02 · Receipt model and canonical hash

- **Goal:** The receipt type (chain, cluster or chain id, method, params, finality, slot or block number and hash, fetched time, raw bytes) and the sha256 of its canonical normalised form.
- **Files touched:** `crates/burn-core/src/receipt/**`, `crates/burn-core/tests/receipt.rs`
- **Depends on:** BW-05-01
- **Acceptance:** The canonical form is documented and stable under key order and number encoding; golden-hash tests pin it; raw bytes are kept exactly as fetched. Plus the Definition of Done.
- **Out of scope:** Fetching
- **Estimate:** M

### BW-05-03 · ChainAdapter trait

- **Goal:** The trait every chain implements: address, transaction, transfer, program or contract call, and block anchor in core, with chain detail behind typed extension fields.
- **Files touched:** `crates/burn-core/src/chain/**`, `crates/burn-core/tests/adapter_shapes.rs`
- **Depends on:** BW-05-02
- **Acceptance:** A Solana-shaped and an EVM-shaped mock adapter both implement the trait in tests, so it isn't Solana-shaped; every adapter call returns receipts. Plus the Definition of Done.
- **Out of scope:** Real adapters
- **Estimate:** M

### BW-05-04 · Receipt cache

- **Goal:** A local content-addressed cache keyed by receipt, so re-runs and verification don't pay for the same call twice.
- **Files touched:** `crates/burn-core/src/cache/**`, `crates/burn-core/tests/cache.rs`
- **Depends on:** BW-05-02
- **Acceptance:** A second identical fetch makes no network call (mock transport); a corrupted entry is detected by its hash and re-fetched. Plus the Definition of Done.
- **Out of scope:** Remote caches
- **Estimate:** S

### BW-05-05 · Solana adapter

- **Goal:** The Solana adapter over JSON-RPC to a user-supplied endpoint: transactions, signatures for an address, blocks and accounts.
- **Files touched:** `crates/burn-chain-solana/**`, `Cargo.toml` (workspace member), `Cargo.lock`
- **Depends on:** BW-05-03, BW-05-04
- **Acceptance:** Tests run on recorded responses with no live network in CI; failed transactions are handled the way the case format records them; no provider key appears in code, tests or recordings; each dependency has an intake note. Plus the Definition of Done.
- **Out of scope:** Other chains; indexers
- **Estimate:** L

### BW-05-06 · Case-folder writer

- **Goal:** Write receipts and derived records into a case folder in the shared case format.
- **Files touched:** `crates/burn-core/src/case/**`, `crates/burn-core/tests/schema_conformance.rs`
- **Depends on:** BW-05-02, BW-04-17
- **Acceptance:** Everything written validates against the case-format JSON Schema; the TypeScript FixtureSource loads a folder the writer produced. Plus the Definition of Done.
- **Out of scope:** Reading other formats
- **Estimate:** M

### BW-05-07 · burn fetch and burn case

- **Goal:** The `burn` binary: `burn fetch` turns a signature or address into receipts in a case folder; `burn case` creates and inspects one.
- **Files touched:** `crates/burn-cli/**`, `Cargo.toml` (workspace member), `Cargo.lock`
- **Depends on:** BW-05-05, BW-05-06
- **Acceptance:** `burn fetch --chain solana --rpc <url> <signature|address>` writes receipts into the folder; every command has `--help`; exit codes are documented. Plus the Definition of Done.
- **Out of scope:** Verification
- **Estimate:** M

### BW-05-08 · burn verify

- **Goal:** Re-fetch every receipt in a case and report `match`, `mismatch` (with a diff) or `unavailable`. Off-chain sources are reported as cited, not chain-verifiable.
- **Files touched:** `crates/burn-core/src/verify/**`, `crates/burn-cli/src/verify.rs`, `crates/burn-core/tests/verify.rs`
- **Depends on:** BW-05-07
- **Acceptance:** `unavailable` never counts as a pass; any mismatch exits non-zero; output is human-readable by default and JSON with `--json`; tests cover match, mismatch, pruned history and an off-chain source. Plus the Definition of Done.
- **Out of scope:** Fixing mismatches
- **Estimate:** M

### BW-05-09 · Verify the public KYLIE subset

- **Goal:** Run `burn verify` on the KYLIE subset Storm approves for publication, and make it the README's first demo.
- **Files touched:** `cases/public/kylie-2026-001/**`, `README.md`
- **Depends on:** BW-05-08
- **Acceptance:** Storm's approval of the exact bundle (its hash) is recorded in the PR; the verify report is committed beside the case; E-5 and E-6 report as cited off-chain; bystander addresses follow the publication rules. Plus the Definition of Done.
- **Out of scope:** Any case data Storm hasn't approved
- **Estimate:** M
