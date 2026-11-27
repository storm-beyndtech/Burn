# M23 · Signed releases

Code signing, auto-update, changesets, SBOM, release workflow.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-23-01 · Release workflow

- **Goal:** tauri-action builds Windows, macOS and Linux from a tag; uploads to GitHub Releases as drafts.
- **Files touched:** `.github/workflows/release.yml`
- **Depends on:** M22
- **Acceptance:** Tag on a fork produces three draft artifacts. Plus the Definition of Done.
- **Out of scope:** Publishing (Storm only)
- **Estimate:** M

### BW-23-02 · Signing and updater

- **Goal:** Authenticode, Developer ID + notarisation, Tauri updater keys and `latest.json`.
- **Files touched:** `apps/desktop/src-tauri/tauri.conf.json`, workflow secrets (names only)
- **Depends on:** BW-23-01
- **Acceptance:** Signed builds verify; updater moves v0.1.0 → v0.1.1 in a test. Plus the Definition of Done.
- **Out of scope:** Buying certificates (Storm)
- **Estimate:** M

### BW-23-03 · Changesets and SBOM

- **Goal:** Changelog from changesets; CycloneDX SBOM attached to releases.
- **Files touched:** `.changeset/**`, workflow step
- **Depends on:** BW-23-01
- **Acceptance:** Release notes generated; SBOM file attached. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S
