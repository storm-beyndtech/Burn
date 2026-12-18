# ADR-024: Apache-2.0, and recorded provenance for anything brought in

- **Status:** accepted; amended by ADR-030
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
The new repo will take code and ideas from two places: the OpenCode fork (`burn-release`), which carries the upstream MIT `LICENSE` and an Apache-2.0 `LICENSE-BURN` for Burn's own files, and `rugburn-client`, which is Storm's own code with no licence file yet.

## Decision
- The handbook and the new repo are licensed **Apache-2.0**, matching `LICENSE-BURN`. `LICENSE` holds the Apache-2.0 text; `NOTICE.md` starts with "Burn Workstation, Copyright 2026 Victor Nwachukwu" and lists third-party credits.
- Anything brought in gets an intake note in `docs/intake/` (template: [templates/intake.md](../templates/intake.md)) **before** the files are copied. The note records exact source paths and their provenance:
  - **Fork, upstream OpenCode files:** MIT. ~~Keep the MIT header and add the OpenCode credit to NOTICE.md.~~ Amended by ADR-030: they are studied, not copied.
  - **Fork, Burn files (covered by LICENSE-BURN):** Apache-2.0, Storm's. They stay Apache-2.0; never relabel them MIT.
  - **rugburn-client:** Storm's own code, licensed Apache-2.0 as it enters this repo. The intake note says so.
- When a file's origin in the fork is unclear, the note says "unclear" and the file waits for Storm.

## Alternatives considered
MIT for the new repo (would mean relicensing Apache-2.0 Burn files, and gives no patent grant).

## Consequences
Every imported file can be traced to its source and licence. Contributors sign nothing extra; Apache-2.0 section 5 covers contributions.
