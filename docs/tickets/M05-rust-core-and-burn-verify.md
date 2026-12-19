# M05 · Rust core and burn verify

Cargo workspace, receipts and canonical hashing, the ChainAdapter trait, the receipt cache, the Solana adapter, the case-folder writer, and the `burn fetch` and `burn verify` commands, ending with a verify run on the approved public KYLIE subset (ADR-025).

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-05-01 · Cargo workspace and CI

- **Goal:** A Cargo workspace beside the pnpm workspace, with `crates/burn-core` empty, a pinned stable toolchain, licence checks and a CI job.
- **Files touched:** `Cargo.toml`, `Cargo.lock`, `rust-toolchain.toml`, `deny.toml`, `crates/burn-core/{Cargo.toml,src/lib.rs}`, `.github/workflows/ci.yml`, `package.json` (script `check:rust`), `.gitignore` (the `target/` build folder)
- **Depends on:** M4
- **Acceptance:** `cargo fmt --check`, `cargo clippy -- -D warnings` and `cargo test` run in CI; `cargo deny` fails any licence outside MIT, ISC, Apache-2.0 or BSD (Unicode-3.0 joins them in BW-05-07, ADR-041); `pnpm check:rust` runs the same three locally. Plus the Definition of Done.
- **Out of scope:** Any chain code
- **Estimate:** S

### BW-05-02 · Receipt model and canonical hash

- **Goal:** The receipt type (chain, cluster or chain id, method, params, finality, slot or block number and hash, fetched time, raw bytes) and the sha256 of its canonical normalised form.
- **Files touched:** `crates/burn-core/src/receipt/**`, `crates/burn-core/tests/receipt.rs`, `crates/burn-core/src/lib.rs` (its module line), `crates/burn-core/Cargo.toml` and `Cargo.lock` (when it adds a dependency)
- **Depends on:** BW-05-01
- **Acceptance:** The canonical form is documented and stable under key order and number encoding; golden-hash tests pin it; raw bytes are kept exactly as fetched. Plus the Definition of Done.
- **Out of scope:** Fetching
- **Estimate:** M

### BW-05-03 · ChainAdapter trait

- **Goal:** The trait every chain implements: address, transaction, transfer, program or contract call, and block anchor in core, with chain detail behind typed extension fields.
- **Files touched:** `crates/burn-core/src/chain/**`, `crates/burn-core/tests/adapter_shapes.rs`, `crates/burn-core/src/lib.rs` (its module line), `crates/burn-core/Cargo.toml` and `Cargo.lock` (when it adds a dependency)
- **Depends on:** BW-05-02
- **Acceptance:** A Solana-shaped and an EVM-shaped mock adapter both implement the trait in tests, so it isn't Solana-shaped; every adapter call returns receipts. Plus the Definition of Done.
- **Out of scope:** Real adapters
- **Estimate:** M

### BW-05-04 · Receipt cache

- **Goal:** A local content-addressed cache keyed by receipt, so re-runs don't pay for the same call twice. Verification never answers from it (ADR-025, amended).
- **Files touched:** `crates/burn-core/src/cache/**`, `crates/burn-core/tests/cache.rs`, `crates/burn-core/src/lib.rs` (its module line), `crates/burn-core/Cargo.toml` and `Cargo.lock` (when it adds a dependency)
- **Depends on:** BW-05-02
- **Acceptance:** A second identical fetch makes no network call (mock transport); a corrupted entry is detected by its hash and re-fetched; a caller can bypass the cache for a request. Plus the Definition of Done.
- **Out of scope:** Remote caches
- **Estimate:** S

### BW-05-05 · Solana adapter

- **Goal:** The Solana adapter over JSON-RPC to a user-supplied endpoint: transactions, signatures for an address, blocks and accounts.
- **Files touched:** `crates/burn-chain-solana/**`, `Cargo.toml` (workspace member), `Cargo.lock`, `biome.json` (keeps the recorded responses out of the formatter, so their bytes stay exact)
- **Depends on:** BW-05-03, BW-05-04
- **Acceptance:** Tests run on recorded responses with no live network in CI; failed transactions are handled the way the case format records them; no provider key appears in code, tests or recordings; each dependency has an intake note. Plus the Definition of Done.
- **Out of scope:** Other chains; indexers
- **Estimate:** L

### BW-05-06 · Case-folder writer

- **Goal:** Write receipts and derived records into a case folder in the shared case format: receipts in `receipts/`, and each transaction's transfers as a transfer table (ADR-042).
- **Files touched:** `crates/burn-core/src/case/**`, `crates/burn-core/tests/schema_conformance.rs`, `crates/burn-core/tests/case-folder/**` (the writer's golden output), `crates/burn-core/src/lib.rs` (its module line), `crates/burn-core/Cargo.toml` and `Cargo.lock` (when it adds a dependency), `packages/case-model/src/schema/receipt.ts`, `packages/case-model/src/index.ts` (its export line), `packages/case-model/test/schema-conformance.test.ts` (the receipt format), `packages/case-model/test/rust-case-folder.test.ts`, `packages/case-model/schema/case-format.schema.json` (regenerated), `biome.json` (keeps the golden folder and the Rust build folder out of the formatter)
- **Depends on:** BW-05-02, BW-04-17
- **Acceptance:** Everything written validates against the case-format JSON Schema; the TypeScript FixtureSource loads a folder the writer produced. Plus the Definition of Done.
- **Out of scope:** Reading other formats
- **Estimate:** M

### BW-05-07 · burn fetch and burn case

- **Goal:** The `burn` binary: `burn fetch` turns a signature or address into receipts in a case folder; `burn case` creates and inspects one.
- **Files touched:** `crates/burn-cli/**`, `Cargo.toml` (workspace member), `Cargo.lock`, `deny.toml` (Unicode-3.0 joins the allow list, ADR-041, and licences are checked for the platforms Burn ships for), `crates/burn-chain-solana/src/lib.rs` and `crates/burn-chain-solana/tests/cache.rs` (the adapter reads through the receipt cache, so a cached answer keeps its first `fetched_at`)
- **Depends on:** BW-05-05, BW-05-06
- **Acceptance:** `burn fetch --chain solana --rpc <url> <signature|address>` writes receipts into the folder; every command has `--help`; exit codes are documented. Plus the Definition of Done.
- **Out of scope:** Verification
- **Estimate:** M

### BW-05-08 · burn verify

- **Goal:** Re-fetch every receipt in a case and report `match`, `mismatch` (with a diff) or `unavailable`. Off-chain sources are reported as cited, not chain-verifiable.
- **Files touched:** `crates/burn-core/src/verify/**`, `crates/burn-cli/src/verify.rs`, `crates/burn-cli/src/{args.rs,lib.rs,main.rs}` and `crates/burn-cli/README.md` (the command's wiring, help and exit codes), `crates/burn-cli/tests/verify.rs`, `crates/burn-core/tests/verify.rs`, `crates/burn-core/src/lib.rs` (its module line), `crates/burn-core/Cargo.toml` and `Cargo.lock` (when it adds a dependency)
- **Depends on:** BW-05-07
- **Acceptance:** Every receipt is read again, never from the cache; `unavailable` never counts as a pass; exit codes and `--offline` follow ADR-025 (amended); output is human-readable by default and lists every outcome with `--json`; tests cover match, mismatch, pruned history, an off-chain source, a warm cache with a changed remote response (`mismatch`), a warm cache with a timeout (`unavailable`), the same response with a different request id (`match`), a changed inner instruction (`mismatch`) and `--offline` with no network. Plus the Definition of Done.
- **Out of scope:** Fixing mismatches
- **Estimate:** M

### BW-05-09 · Verify the public KYLIE subset

- **Goal:** Run `burn verify` on the KYLIE subset Storm approves for publication, and make it the README's first demo.
- **Files touched:** `cases/public/kylie-2026-001/**`, `README.md`, `biome.json` (the case folder is left out of formatting: its receipts are checked byte for byte)
- **Depends on:** BW-05-08
- **Acceptance:** Storm's approval of the exact bundle (its hash) is recorded in the PR; the verify report is committed beside the case; E-5 and E-6 report as cited off-chain; bystander addresses follow the publication rules. Plus the Definition of Done.
- **Out of scope:** Any case data Storm hasn't approved
- **Estimate:** M

BW-05-10 to BW-05-14 come from the review of M4 on 2026-12-17 (Storm): identity, coverage and the shared adversarial case are settled alongside the Rust core and the decoded transactions they depend on, not before them. BW-05-11 to BW-05-14 follow the record and event identity rules in ADR-032 (drafted in that review, accepted 2026-12-18).

### BW-05-10 · One adversarial case for every layer

- **Goal:** A seeded synthetic case holding the traps an investigation can fall into: a fee payer who sponsors wallets without funding them, a genuine transfer, two identical legs in one transaction, a missing interval, a contradicting explanation and a later matching transfer. The graph, the Rust core and the M6 views test against the same expected ids, roles, exclusions and totals.
- **Files touched:** `packages/fixtures/scripts/*.ts`, `packages/fixtures/README.md`, `packages/fixtures/test/**`
- **Depends on:** BW-04-22
- **Acceptance:** The same seed gives the same bytes; the expected ids, roles, exclusions and totals are a golden file; the launch-desk and worst-case seeds are unchanged. Plus the Definition of Done.
- **Out of scope:** Real case data
- **Estimate:** M

### BW-05-11 · Durable record references

- **Goal:** A reference to a case record that survives its file moving: case namespace and record id, optionally pinned to a content digest. Resolving gives the record, says it is missing, or reports a collision; it never quietly picks one. ADR-031's path-based graph ids stay as local handles.
- **Files touched:** `packages/case-model/src/schema/reference.ts`, `packages/case-model/src/model/references.ts`, `packages/case-model/src/index.ts`, `packages/case-model/schema/case-format.schema.json`, `packages/case-model/test/references.test.ts`, `packages/case-model/test/schema-conformance.test.ts`
- **Depends on:** BW-04-21, BW-04-17
- **Acceptance:** Tests cover a moved file, a duplicate id, a path recreated with different bytes and a note with no id referenced by block; a read-only source is never written. Plus the Definition of Done.
- **Out of scope:** Assigning ids when a folder opens; replacing graph ids
- **Estimate:** M

### BW-05-12 · Sealed input manifest

- **Goal:** A versioned list of the files a result was computed from: case namespace, relative path, byte length and SHA-256 of each allowed file, and the declared network. It leaves out itself, caches, UI state and secrets. `burn verify` and findings pin it.
- **Files touched:** `packages/case-model/src/schema/manifest.ts`, `packages/case-model/src/model/manifest.ts`, `packages/case-model/src/index.ts`, `packages/case-model/schema/case-format.schema.json`, `packages/case-model/test/manifest.test.ts`, `packages/case-model/test/schema-conformance.test.ts`
- **Depends on:** BW-05-11, BW-04-04
- **Acceptance:** File order doesn't change the digest; a one-byte change to evidence does, and UI state doesn't; path traversal and collisions are rejected; a source that can't read a consistent set says so. Plus the Definition of Done.
- **Out of scope:** Git, writing to disk, remote storage
- **Estimate:** M

### BW-05-13 · Exact transfer identity and every sighting

- **Goal:** A decoded transfer is identified by its transaction, instruction (outer and inner) and leg, so two identical legs stay two transfers. Every file that records a transfer stays attached to it. ADR-031's matching of identical rows becomes the fallback for files with no instruction position, and says when it can't tell how many transfers there were; the same position with different values is a conflict, never "first file wins".
- **Files touched:** `packages/case-model/src/graph/*.ts`, `packages/case-model/src/graph/extract/*.ts`, `packages/case-model/src/graph/README.md`, `packages/case-model/src/index.ts`, `packages/case-model/test/*.test.ts`, `packages/fixtures/test/**`, `crates/burn-core/src/case/mod.rs`, `crates/burn-core/tests/schema_conformance.rs` and `crates/burn-core/tests/case-folder/**` (the case-folder writer's `instruction` and `network` columns, ADR-042)
- **Depends on:** BW-05-05, BW-05-10, BW-05-11
- **Acceptance:** Tests cover two identical legs, partial exports in different orders, a conflicting position, deleting the file a transfer was first read from, and the same signature on two networks; the incremental index still equals a rebuild. Plus the Definition of Done.
- **Out of scope:** Guessing which old export row is which transfer
- **Estimate:** L

### BW-05-14 · Coverage on evidence answers

- **Goal:** An evidence query (for workflows, `burn verify` and agents, not for drawing) says what it covered: network, time range, provider and whether its pages were complete, rows skipped, edges filtered out, and whether it stopped at a budget. A case that doesn't say defaults to unknown. A display cap never changes an analytical answer.
- **Files touched:** `packages/case-model/src/schema/coverage.ts`, `packages/case-model/src/graph/evidence-query.ts`, `packages/case-model/src/graph/README.md`, `packages/case-model/src/index.ts`, `packages/case-model/schema/case-format.schema.json`, `packages/case-model/test/evidence-query.test.ts`, `packages/case-model/test/schema-conformance.test.ts`, `packages/fixtures/test/**`
- **Depends on:** BW-05-05, BW-05-12, BW-05-13
- **Acceptance:** Missing history, skipped rows, a confidence it couldn't judge, undated transfers and a stopped run are each told apart; "no path" says within what; changing a display limit leaves the analytical result's digest unchanged. Plus the Definition of Done.
- **Out of scope:** Fetching more pages; billing; controls in views
- **Estimate:** L
