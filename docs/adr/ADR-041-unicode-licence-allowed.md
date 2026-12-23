# ADR-041: Unicode-3.0 joins the allowed licences

- **Status:** accepted 2026-12-18
- **Date:** 2026-12-18
- **Deciders:** Storm (Victor Nwachukwu)

## Context
The licence rule (12-agent-rules, ADR-025) allows MIT, ISC, Apache-2.0 and BSD. BW-05-07 needs an HTTP client for `burn fetch --rpc <url>`, and ADR-025 names `reqwest` and `tokio`.

On 2026-12-18 a trial workspace with `reqwest` 0.12.28 (rustls, native roots) was checked with `cargo deny` against Burn's `deny.toml`. Unicode-3.0 was the only licence that failed. It comes from two sources that nearly every Rust HTTP stack pulls in:
- the ICU4X crates (`icu_*`, `zerovec`, `yoke`, `tinystr`, `litemap`, `writeable`, `potential_utf`), through `url` and `idna`, for international domain names;
- `unicode-ident`, through `proc-macro2`, which every derive macro uses.

`ring` passed, as Apache-2.0 AND ISC.

Unicode-3.0 is the Unicode Consortium's licence for its data files and the code built on them. It is OSI-approved and permissive: use, copy, change and redistribute are allowed, with the notice kept.

## Decision
- **Unicode-3.0 is allowed** alongside MIT, ISC, Apache-2.0 and BSD, for Rust crates and JavaScript packages alike. `deny.toml` adds it to its allow list in BW-05-07, the first ticket whose dependencies need it.
- Everything else in the rule stays:
  - a new dependency needs an ADR;
  - versions are pinned exactly;
  - Rust crates get an intake row.
- The JavaScript licence check in CI (14-release) fails only on the licences it names, so Unicode-3.0 already passes there.

## Alternatives considered
- **A small HTTPS client written for Burn over `rustls`:** avoids `url` and ICU, but `unicode-ident` still comes in through any derive. Burn would then maintain network code (redirects, proxies, chunked bodies, timeouts) that `reqwest` already gets right.
- **The official Solana RPC client crates:** they pull in the same ICU and `unicode-ident` crates. They also decode responses and drop the bytes a receipt keeps (see `docs/intake/rust-dependencies.md`).
- **An exception for these crates only:** `cargo deny` supports it, but the list would grow with every dependency that uses ICU, and the licence is the same each time.

## Consequences
- **Easier:** BW-05-07 can use `reqwest` and `tokio` as ADR-025 planned. Later crates that use ICU or derive macros need no exception.
- **Harder:** nothing new to check. `cargo deny` still fails any other licence.
- **Amends:** 12-agent-rules rule 5 (and `AGENTS.md`), ADR-025's dependency line, and BW-05-01's acceptance.
