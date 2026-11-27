# 14 · Release

## Pipeline

| Stage | Trigger | What runs | Output |
|---|---|---|---|
| Local | save | Vite HMR, Biome on save | – |
| Pre-commit | `git commit` | lint-staged (Biome, stylelint on staged files) | – |
| PR | push to a PR | `ci.yml`: install (cached), lint, boundaries, stylelint, typecheck, unit, stories (with visual), e2e, build, ticket-scope, gitleaks. `perf.yml` when the knowledge graph, viz, themes or the layout engine change | Vercel preview URL, perf artifact |
| Main | Storm merges | the same checks, then the Vercel production deploy of `apps/web` (Storm approves the deploy) | `workstation.rugburn.io` |
| Desktop | Storm pushes tag `vX.Y.Z` | `release.yml`: tauri-action builds Windows (`.msi`, `.exe`), macOS (`.dmg`, universal) and Linux (`.AppImage`, `.deb`), signs them, generates an SBOM (CycloneDX) and writes `latest.json` for the updater | Draft GitHub Release (Storm publishes) |

## Signing (M23)

| Platform | What | Cost / note |
|---|---|---|
| Windows | Authenticode cert (OV or EV) or Azure Trusted Signing | Paid. Storm buys it when it's worth it |
| macOS | Apple Developer ID plus notarisation | $99/yr Apple Developer Program |
| Linux | No signing; checksums published | Free |
| Updater | Tauri updater keypair; public key in `tauri.conf.json`, private key as a CI secret | Free |

Secrets are referenced by name only in workflows. They're never printed, logged or committed.

## Versioning

- Semver, with changesets for change notes: each PR that users would notice adds a `.changeset/*.md`.
- `0.x` until M19 is done. `1.0.0` is the first public desktop release.

## Supply chain

- Lockfile committed, and installs use `--frozen-lockfile`.
- GitHub Actions pinned to commit SHAs, and Dependabot updates them weekly.
- Each workflow sets `permissions:` to the minimum it needs.
- An SBOM is attached to every release.
- NOTICE.md lists every bundled third-party asset (fonts, icons, themes).
- A licence check runs in CI (`license-checker-rseidelsohn`). It fails on GPL, AGPL, LGPL, EPL, CC BY-SA or unknown licences in runtime dependencies.
