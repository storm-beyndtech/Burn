# Intake: Rust dependencies

One note for the crates the Rust workspace depends on (ADR-025). Each row is added by the ticket that brings the crate in. Every crate is pinned exactly in its `Cargo.toml`, and `cargo deny` (deny.toml) fails any licence outside MIT, ISC, Apache-2.0 or BSD.

- **Ticket:** BW-05-02, then each later M5 ticket that adds a crate
- **Sources:** crates.io, at the versions below
- **Purpose:** what ADR-025 names: hashing now, then serde, tokio and reqwest, and the chain clients, as tickets need them
- **Provenance and licence:** dependencies, not copied code (ADR-030). The licence comes from each crate's manifest and is checked by `cargo deny`.
- **Destination:** `[dependencies]` of the crate that uses it; `Cargo.lock`
- **Permitted changes:** none. Crates are used as published.
- **Changes made:** none
- **Not brought in:** `serde`/`serde_json` for receipts. The canonical form needs exact numbers, duplicate-key rejection and code-point key order, so `burn-core` parses JSON with its own strict reader (`src/receipt/canonical.rs`). The official Solana RPC client crates, which ADR-025 lists (BW-05-05): they decode a response into types and drop the bytes, and a receipt keeps the response exactly as it arrived. `burn-chain-solana` builds its JSON-RPC requests itself and depends only on `burn-core`.

| Crate | Version | Licence | Used by | Added in | Why |
|---|---|---|---|---|---|
| `sha2` | 0.11.3 | MIT OR Apache-2.0 | `burn-core` | BW-05-02 | SHA-256 of a receipt's canonical form, its request and its raw bytes |
| `reqwest` | 0.13.5 | MIT OR Apache-2.0 | `burn-cli` | BW-05-07 | HTTPS to the user's JSON-RPC endpoint. Its `rustls` feature brings rustls on `aws-lc-rs` (licences ISC, Apache-2.0, MIT and BSD-3-Clause, checked by `cargo deny`), with post-quantum key exchange and certificates from the operating system |
| `reqwest`'s `gzip` feature | 0.13.5 | MIT OR Apache-2.0 | `burn-cli` | BW-05-17 | Answers arrive compressed: a whole block is 2.5 MB instead of 12 MB (ADR-053). It brings `async-compression`, `compression-codecs`, `compression-core`, `flate2`, `crc32fast`, `miniz_oxide`, `adler2` (all under MIT or Apache-2.0), `simd-adler32` and `memchr` (MIT) |
| `tokio` | 1.54.2 | MIT | `burn-cli` | BW-05-07 | The single-threaded runtime the HTTP transport runs on (`rt`, `time`) |
