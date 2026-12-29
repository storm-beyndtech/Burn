# ADR-050: MPL-2.0 and Zlib, for the crates under Tauri

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Storm (Victor Nwachukwu)

## Context
ADR-012 picks Tauri 2 for the desktop app. The licence rule (12-agent-rules, rule 5; `deny.toml`) allows MIT, ISC, Apache-2.0, BSD, Unicode-3.0 and the Unlicense.

On 2026-12-29 Tauri 2.13.1 and tauri-build 2.8.1 were resolved in a scratch project, and the licence of each of the 379 crates was read from crates.io. Seven fail the rule:

| Licence | Crates | Brought in by |
|---|---|---|
| MPL-2.0 | `cssparser` 0.38.0, `cssparser-macros` 0.7.1, `dtoa-short` 0.3.5, `selectors` 0.41.0 | `dom_query`, which `tauri-utils` and `wry` use |
| MPL-2.0 | `option-ext` 0.2.0 | `dirs`, which `tauri` uses to find the system's folders |
| Zlib | `foldhash` 0.2.0 | `dom_query` |
| Zlib | `zlib-rs` 0.6.10 | `png`, which reads the app's icons |

They come with Tauri's core, so no choice of features was found that leaves them out.

- **MPL-2.0** is copyleft one file at a time. Burn's own files keep Apache-2.0. If Burn changed one of these crates' files, that file would have to be published under MPL-2.0. A shipped app has to say where the source of these crates can be had.
- **Zlib** is permissive, like MIT, and asks for less.

## Decision
- **Zlib is allowed**, for any crate or package.
- **MPL-2.0 is allowed for the five crates above and no others**, as named exceptions in the desktop app's own `apps/desktop/src-tauri/deny.toml`, so that the rule for the core, the CLI and the harness doesn't loosen. They are used as published and never changed.
- The desktop app's notices list them, their licence and where their source is.
- "Copyleft projects stay off limits as sources" (ADR-030) is unchanged: these are used as libraries and never studied for code to write.

## Alternatives considered
- **Allow MPL-2.0 everywhere:** simpler, but the next such crate would come in without anyone deciding.
- **Electron:** it ships a whole Chromium, with many more licences to go through, and it reopens ADR-012.
- **No desktop app:** outside Chromium a browser has no reliable way into a local folder (ADR-012), and `burn verify` stays a command line.

## Consequences
- **Easier:** the desktop app can be built as ADR-012 planned.
- **Left open:** a Linux build also brings `target-lexicon` 0.13.5, under Apache-2.0 WITH LLVM-exception (Apache-2.0 with one more permission). The first count read it as plain Apache-2.0. The desktop app's check covers Windows and macOS until this is decided.
- **Harder:** a Tauri update that brings another MPL-2.0 crate fails CI until it is decided.
- **Amends:** 12-agent-rules rule 5 (and `AGENTS.md`), `deny.toml` (Zlib), and the licence answer in 15-defend-it.
