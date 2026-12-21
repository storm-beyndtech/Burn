# ADR-043: The Unlicense joins the allowed licences

- **Status:** accepted 2026-12-21
- **Date:** 2026-12-21
- **Deciders:** Storm (Victor Nwachukwu)

## Context
The licence rule (12-agent-rules, rule 5) allows MIT, ISC, Apache-2.0 and BSD. ADR-041, on the M5 branch, adds Unicode-3.0. ADR-010 picks visx for the M6 timeline, heatmap and axis views.

On 2026-12-20 BW-06-C17 (VizAxis) tried visx 4.0.0. Every visx chart package depends on `@visx/scale`. `@visx/scale` depends on `@visx/vendor`, which bundles the d3 modules, `d3-delaunay` 6.0.2 among them. Through `delaunator` 5.1.0, that pulls in `robust-predicates` 3.0.3, which is under the Unlicense. Everything else in the tree is MIT or ISC. VizAxis was built on `d3-scale` (ISC) instead, and visx wasn't added.

The Unlicense puts the code in the public domain and, where that isn't possible, grants every right with no conditions. It is OSI-approved and asks for less than MIT does.

## Decision
- **The Unlicense is allowed** alongside MIT, ISC, Apache-2.0, BSD and Unicode-3.0, for JavaScript packages and Rust crates alike. Rust's `deny.toml` adds it the first time a crate needs it.
- **visx may be used** as ADR-010 planned. Components already built on `d3-scale` stay as they are.
- Everything else in the rule stays:
  - a new dependency needs an ADR (ADR-010 covers visx);
  - versions are pinned exactly.
- The JavaScript licence check in CI (14-release) fails only on the licences it names, so the Unlicense already passes there.

## Alternatives considered
- **Leave visx out and build every chart on d3 modules directly:** possible, since `d3-scale`, `d3-shape` and `d3-array` are ISC. But Burn would then write and maintain the axis, tooltip and brush code that visx already gets right, which ADR-010 chose not to do.
- **An exception for `robust-predicates` only:** the licence check would need a package list that grows with each new case, for a licence that asks nothing.

## Consequences
- **Easier:** the M6 charts can use visx. Later packages under the Unlicense need no exception.
- **Harder:** nothing new to check.
- **Amends:** 12-agent-rules rule 5 (and `AGENTS.md`), and the licence answer in 15-defend-it. When M5 merges, rule 5 reads "MIT, ISC, Apache-2.0, BSD, Unicode-3.0 (ADR-041) or the Unlicense (ADR-043)".
