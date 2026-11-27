# Intake: handbook

- **Ticket:** BW-01-06; intake recorded before BW-01-01 under the standing intake exception.
- **Sources:** `C:\Users\user\Downloads\burn-workstation-plan\docs\**` except `archive\**`; `C:\Users\user\Downloads\burn-workstation-plan\docs\12-agent-rules.md`; `C:\Users\user\Downloads\burn-workstation-plan\docs\13-contributing.md`; `C:\Users\user\Downloads\burn-workstation-plan\LICENSE`. Local revised plan package supplied by Storm; no source commit identifier supplied.
- **Purpose:** Bring in the source-of-truth handbook, agent rules, contributing instructions and repository licence for the M1 skeleton.
- **Provenance and licence:** Handbook, Apache-2.0, Victor Nwachukwu; confirmed by Storm and ADR-024. This is not upstream OpenCode code or a fork-code intake.
- **Destination:** `docs/**` excluding `docs/archive/**`; `AGENTS.md`; `CONTRIBUTING.md`; `LICENSE`.
- **Permitted changes:** No content, encoding or line-ending changes. Omit the source `docs/archive/` directory. Add this independently authored note at `docs/intake/handbook.md`. Copy agent rules, contributing instructions and licence byte for byte to their root destinations.
- **Approval:** Storm's M1 go-ahead explicitly directs writing this note first, then copying the handbook under the revised BRIEF-01. Approval covers only the unchanged sources and destinations listed above.
- **Changes made:** Copied 72 handbook files, excluding `archive/`, plus the root agent rules, contributing instructions and licence. No source content, encoding or line endings changed. SHA-256 comparisons confirmed all 72 handbook files and all three root copies match their source bytes. `docs/intake/` is the only added handbook directory. The source already includes Storm's Gitleaks CLI correction in `docs/13-contributing.md`; no local handbook amendment was made.
- **Not brought in:** `docs/archive/**`, plan generators, `PLAN.md`, the plan's root `README.md`, `BRIEF-01-skeleton.md`, fork code, preview code, case data, assets and environment files.

## Approved pre-M2 handbook sync

- **Ticket:** BW-02-01 documentation prerequisite; committed separately before implementation at Storm's request.
- **Approval:** Storm explicitly approved copying these source amendments, keeping root `AGENTS.md` in sync, and recording the checksums in one docs-sync commit. No local handbook edits are permitted.
- **Purpose:** Define local-main prerequisite verification and the explicitly authorised fast-forward exception, expand BW-02-01's file scope, and correct the molecule-import example.
- **Sources and destinations:** The three paths below are relative to `C:\Users\user\Downloads\burn-workstation-plan\` at source and to this repository at destination. `docs/12-agent-rules.md` also supplies root `AGENTS.md`. Provenance remains the handbook, Apache-2.0.
- **SHA-256, `docs/12-agent-rules.md` and root `AGENTS.md`:**
  - Previous M1 bytes: `da7c8fe3ebb6a318941a3db40ea15b02fd2a600dd5b6d1724907823e315e675a`
  - Approved source: `74e83346a37a682efe029241894bb739dea79c9d1351c2c81ddc694ef2a23082`
- **SHA-256, `docs/tickets/M02-chrome-tokens-workshop-workspace-host.md`:**
  - Previous M1 bytes: `22b29be4f9b1d94f6a645c8440876888e27288bc63d9a6e431467a3ffb30524e`
  - Approved source: `9135e5a47713cdd5315c992d702c5467e5470c48b805f3882cade7489b0cd64c`
- **SHA-256, `docs/03-folder-structure.md`:**
  - Previous M1 bytes: `0203f30409780d5fbed4de3328afb935080a9085124be2e55e9eb6e50a319eee`
  - Approved source: `090503c0017f8720240ef769a61d9ff17060678b1ffb7f88873a566fe0864b2e`
- **Permitted changes:** Replace only these three handbook files and root `AGENTS.md`, byte for byte. Update this intake note. All other source files stay untouched.
- **Changes made:** Re-copied the three handbook files and root `AGENTS.md` with no content, encoding or line-ending conversion. All four destination checksums match the approved sources recorded above.
- **History:** The earlier docs-sync commit `faa2d10` is preserved on `bw-01-01-repo-skeleton`. This sync starts from the M1 baseline `f584116` without rebasing or rewriting that branch.

## Approved intra-milestone prerequisite sync

- **Purpose:** Permit committed, verified prerequisites from the same milestone on its branch, while keeping earlier milestones on `main` and reserving main advancement for an explicitly authorised milestone-end fast-forward.
- **Approval:** Storm explicitly requested this source sync and a separate docs commit before continuing BW-02-02. No other handbook changes are approved in this sync.
- **Source:** `C:\Users\user\Downloads\burn-workstation-plan\docs\12-agent-rules.md`, handbook, Apache-2.0.
- **Destinations:** `docs/12-agent-rules.md` and root `AGENTS.md`, byte-identical copies without content, encoding or line-ending conversion.
- **Previous SHA-256:** `74e83346a37a682efe029241894bb739dea79c9d1351c2c81ddc694ef2a23082`
- **Approved source SHA-256:** `4b494d3d83acf7c165269ce477e4af58dd1a6bb327399b15c10ca7ebc70319c0`
- **Changes made:** Re-copied only the two agent-rule destinations. Both SHA-256 values match the approved source; no content, encoding or line-ending conversion was applied. Local `main` remains at `f584116`.
- **Not brought in:** No other source files, code, assets or dependencies.
