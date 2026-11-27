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
