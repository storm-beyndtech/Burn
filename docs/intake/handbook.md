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

## Approved complete handbook refresh for M2

- **Approval:** Storm approved copying every changed file from the plan's `docs/`, byte for byte, in one separate docs-sync commit before resuming BW-02-02.
- **Source root:** `C:\Users\user\Downloads\burn-workstation-plan\docs\`.
- **Destination root:** `docs/` in this repository; paths below are relative to both roots.
- **Provenance and licence:** Handbook, Apache-2.0. No generator code, implementation code, fonts, dependencies or archived documents enter through this refresh.
- **Purpose:** Bring in exact design-token values and the corrected M2 ticket ordering, package ownership, dependency scope and acceptance checks, including regenerated later-ticket references.
- **Permitted changes:** No content, encoding or line-ending changes to source documents. Keep `archive/` omitted and `intake/` as the only added directory. Agent rules and root `AGENTS.md` are unchanged and must not be re-copied.
- **New source SHA-256 values, recorded before copying:**
  - `03-folder-structure.md`: `396aab6ca6ab30980ee736ef092842561c9e8ce052f1dbcebcb8da83c56efc68`
  - `04-design-tokens.md`: `4b0552bfb156e842611432a054b69f5ca99b6da8f4040dc2e21bc1f985a29658`
  - `05-components.md`: `1ddb3ce3858c975342337aece279842fa24db31b74cf226c26911e6964fc313d`
  - `07-themes.md`: `facaf75815e35177f61dc278102ec63aebc099d0a13c0c5d22e9ffe9c666290e`
  - `08-guardrails.md`: `2f99b52fb8d27f1935bb018c459f2d28be18dc1317511189c20f3f6640dd8673`
  - `tickets/M02-chrome-tokens-workshop-workspace-host.md`: `aed17d9fa5ac7f5ab21cd411a70328117ce7afc33868cf3d62ac8a248caaff12`
  - `tickets/M03-themes.md`: `db94302c14e3188a48acc50f15187cc2856a043499ee16f6a840810639ada065`
  - `tickets/M05-icons-and-explorer.md`: `5cba670df90236396eef28e9ce0d2a65cbe11e5cdc568d26bd3ce2708d23372f`
  - `tickets/M06-commands-and-palette.md`: `de522315e355936750cba5651d816730aa0d6c84aea3d64f94cfd767f6325d49`
  - `tickets/M07-fluid-layout.md`: `329d06e83f739dc9fed914147c72155a219f59ceebd93c46dfa4a9f72074a95d`
  - `tickets/M08-viewers-v1.md`: `d0cd751c4e3a56ddcfb303314d727435dd5a651425565c3f48360f865ca92d35`
  - `tickets/M09-inspector-wikilinks-claims.md`: `f7801e3f4452b50337649d78a40517b82f8815eb71f7784ca51a0e77ceabc62d`
  - `tickets/M11-graph-view.md`: `51f3932d70aa8715b8deb1cf05f4b904fc415c146e6d25504011801787eaa2bf`
  - `tickets/M12-operation-map.md`: `57821c425fe8473449d734df8eef7d2907978c1baca4b165642554f4b5493d8b`
  - `tickets/M13-timeline.md`: `6e3e8a340e55c914d54b55d11ded3f6c41598177f6b6dc5560709cae5957e119`
  - `tickets/M14-heatmap.md`: `d2cacdddcc954f8ad010db9ac9a7b2d4141b2b34d668b07215657fbce7718433`
  - `tickets/M15-sankey.md`: `e84bb20f3052e24b7c530a76eaa7b0282516f9edbc449d05fece3ede0fbb908c`
  - `tickets/M16-agent-request-waterfall.md`: `5ce09906541786a7a0031b141919521d846e500e800206337e900459e61f5f5b`
  - `tickets/M17-analyst-workflows.md`: `4728601680343edceedb1c1636eb689fdc11dd9841901177e70868ca62a707f7`
  - `tickets/M18-work-modes.md`: `ada46f8600b0ab56ba837d8b46c92f624fdbcc205ba58f35250ece8c8eb899aa`
  - `tickets/M19-guided-novice-mode.md`: `d8f48e2130fdb0aa1d58ab94ccfafde5fdc70b8ccefcf8dddc3bbc0b4f7085be`
  - `tickets/M20-foldersource.md`: `f399fe2ff63704a3236fc9197228c44ccf89a65990080174ef444bcf926550d1`
- **Changes made:** Re-copied all 22 changed files without conversion and verified their recorded SHA-256 values. All 72 non-archived source documents match byte for byte. `diff -r <plan>/docs docs` reports only source `archive/` missing and local `intake/` added (expected exit 1 for those directory differences). Both agent-rule copies are unchanged. No implementation files or dependencies changed; `main` remains at `f584116`.

## Approved remote and pull-request rules sync

- **Approval:** Storm explicitly requested this docs-only commit during BW-02-03 and supplied the source checksum. This does not authorise any push or pull-request creation.
- **Source:** `C:\Users\user\Downloads\burn-workstation-plan\docs\12-agent-rules.md`, handbook, Apache-2.0.
- **Destinations:** `docs/12-agent-rules.md` and root `AGENTS.md`, kept byte-identical.
- **Purpose:** Record `origin` as `https://github.com/storm-beyndtech/Burn`, earlier-milestone prerequisites on `origin/main`, and the updated rules for explicitly authorised branch pushes and Storm's squash-merge workflow. No local main advancement is permitted by this sync.
- **Previous SHA-256:** `4b494d3d83acf7c165269ce477e4af58dd1a6bb327399b15c10ca7ebc70319c0`
- **Approved source SHA-256:** `0465343fe6c334eeb46f0c5593a8456c86786478123156d2fa6c8a51705ac36f`
- **Permitted changes:** Copy the approved source without content, encoding or line-ending conversion; mirror it at root and update this intake record. Keep in-progress BW-02-03 implementation changes out of this commit.
- **Changes made:** Copied the two destinations byte for byte and verified both against the supplied SHA-256. Only these two documents and this intake record belong to the docs-sync commit; no push or main update was performed.
