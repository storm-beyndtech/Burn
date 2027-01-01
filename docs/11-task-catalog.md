# 11 · Task catalog

Every milestone is split into tickets, each with one component or one concern. The ticket files live in [tickets/](tickets/), one per milestone.

- **Component tickets** (`BW-MM-Cnn`) build one component from [05-components](05-components.md). They're generated from the inventory, so they all share the same files, acceptance and out-of-scope rules.
- **Concern tickets** (`BW-MM-nn`) cover one non-component job: a config, a registry, an indexer step, a layout action, a skin, a test harness or wiring.

The generator gives concern tickets stable keys in `gen/tickets.py` and turns them into IDs, so renumbering never breaks a "Depends on" line. The ticket files, 05-components and this catalog's tables are generated in the handbook repo (`gen/`). Any hand edit to them must also go into `gen/tickets.py`, `gen/components.py` or `gen/amendments.py` in the same change, or the next rebuild reverts it. `gen/build.py` only lists what it would change unless run with `--write`.

## How to take a ticket

1. Work on the milestone branch (`git fetch origin`, then branch from the latest `origin/main`; see 12-agent-rules). Pick a ticket whose "Depends on" items are on `origin/main`, or committed and verified on this milestone branch.
2. Commit the ticket's work in one or more commits whose subject names the ticket, for example `feat(ui): BW-02-C01 surface atom` or `fix: BW-02-05 snapshot stories at 1x and 2x`.
3. Each commit touches only that ticket's Files touched, plus the standing exceptions: `docs/intake/*.md`, ADRs in `docs/adr/`, generated snapshots, and `pnpm-lock.yaml` when the ticket lists a `package.json`. The ticket-scope check (BW-02-12) checks every commit and fails the PR otherwise.
4. Meet the ticket's acceptance checks and the Definition of Done below.
5. When the milestone's tickets are done, open one PR titled `M<n>: <milestone title>` using the PR template (if Storm asks for an early merge, add `(part 1)`, `(part 2)` and so on). Storm reviews and squash-merges it.

If the ticket turns out to be wrong (missing a file, a dependency or a token), stop and fix the ticket first: change it in the handbook and sync it in a commit that touches only `docs/`. Don't work around it, and don't add a scope exemption.

## Estimates

| Size | Time |
|---|---|
| XS | ≤ 1 hour |
| S | ≤ half a day |
| M | ≤ 1 day |
| L | ≤ 2 days |

Nothing bigger than L. Split it instead.

## Ticket template

Copy [templates/ticket.md](templates/ticket.md):

```md
### BW-MM-nn · Title
- **Goal:** one sentence, the outcome
- **Files touched:** exact paths or globs
- **Depends on:** ticket IDs or components (with IDs)
- **Acceptance:** checks a reviewer can run in under 5 minutes
- **Out of scope:** what not to do, even if tempting
- **Estimate:** XS | S | M | L
```

## Definition of Done

Every ticket, every time:

1. **Scope:** only the listed files changed (ticket-scope check green).
2. **Checks:** `pnpm check` (lint, boundaries, stylelint, typecheck, unit tests) and `pnpm e2e` pass locally and in CI.
3. **Workshop:** for UI, every listed state has a story, `AllStates` is snapshotted, and the a11y addon reports zero violations.
4. **Themes:** for UI, it looks right in all three built-in themes, and the theme coverage test passes.
5. **Keyboard:** everything interactive is reachable and operable by keyboard, with a visible focus ring.
6. **Reduced motion:** with `prefers-reduced-motion`, nothing animates.
7. **Fixtures:** anything showing data is tested on the launch-desk and worst-case fixtures.
8. **Perf:** if it touches `case-model/src/graph`, `viz`, `themes` or `shell/layout`, the perf job shows no regression over 10%.
9. **Docs:**
   - a new component's README spec is filled in;
   - 05-components is updated if a prop or state changed (in the data file);
   - an ADR is added if a dependency or decision changed.
10. **Hygiene:**
    - no secrets, env files or private case data;
    - no `TODO` without a ticket ID;
    - no `console.log`;
    - no disabled lint rules without a comment naming the reason.
11. **Commits:** Conventional Commits with the ticket ID, authored as `Victor Nwachukwu <84206541+storm-beyndtech@users.noreply.github.com>`, with no AI labels or trailers.
12. **Preview:** screenshots at 1440px and 390px for UI are in the PR, plus the Vercel preview link once Storm has set Vercel up (until then the screenshots stand alone).
13. **Fluid:** a new view passes the fluid acceptance suite in every placement (group, edge group, floating, maximised, popout, 390px).

### M1 DoD (staged)

M1 is plumbing with no UI, no ticket-scope check yet and no remote, so it uses this subset:

| Item | M1 |
|---|---|
| 1 Scope | Every file is in BRIEF-01's list or its owner table, plus `pnpm-lock.yaml` and `docs/intake/*.md` (checked by hand; BW-02-12 automates it in M2) |
| 2 Checks | `pnpm check` and `pnpm e2e` pass locally. **CI on the PR: pending Storm's push** |
| 3–8, 13 | Not applicable (no UI, data, perf paths or views yet) |
| 9 Docs | Intake note `docs/intake/handbook.md` written; no ADR needed (ADR-001, ADR-002, ADR-023 cover the dependencies) |
| 10 Hygiene | As written |
| 11 Commits | **Author history: pending Storm's go to commit.** Once he says so, check with BRIEF-01 acceptance 8 |
| 12 Preview | Not applicable (Vercel is set up by Storm later) |

## Index

<!-- gen:ticket-index -->
| M | Milestone | Component tickets | Concern tickets | File |
|---|---|---|---|---|
| 1 | Repo skeleton | 0 | 6 | [tickets/M01-repo-skeleton.md](tickets/M01-repo-skeleton.md) |
| 2 | Chrome, tokens, workshop, workspace host | 6 | 14 | [tickets/M02-chrome-tokens-workshop-workspace-host.md](tickets/M02-chrome-tokens-workshop-workspace-host.md) |
| 3 | Themes and reference intake | 5 | 10 | [tickets/M03-themes-and-reference-intake.md](tickets/M03-themes-and-reference-intake.md) |
| 4 | Case model and knowledge graph | 0 | 22 | [tickets/M04-case-model-and-knowledge-graph.md](tickets/M04-case-model-and-knowledge-graph.md) |
| 5 | Rust core and burn verify | 0 | 22 | [tickets/M05-rust-core-and-burn-verify.md](tickets/M05-rust-core-and-burn-verify.md) |
| 6 | Knowledge-graph views | 20 | 63 | [tickets/M06-knowledge-graph-views.md](tickets/M06-knowledge-graph-views.md) |
| 7 | Commands, Explorer and fluid layout | 24 | 34 | [tickets/M07-commands-explorer-and-fluid-layout.md](tickets/M07-commands-explorer-and-fluid-layout.md) |
| 8 | Desktop | 4 | 13 | [tickets/M08-desktop.md](tickets/M08-desktop.md) |
| 9 | Inspector, claims and viewers | 29 | 16 | [tickets/M09-inspector-claims-and-viewers.md](tickets/M09-inspector-claims-and-viewers.md) |
| 10 | Agent harness | 4 | 10 | [tickets/M10-agent-harness.md](tickets/M10-agent-harness.md) |
| 11 | Automated and analyst workflows | 8 | 14 | [tickets/M11-automated-and-analyst-workflows.md](tickets/M11-automated-and-analyst-workflows.md) |
| 12 | Second chain: Base | 0 | 14 | [tickets/M12-second-chain-base.md](tickets/M12-second-chain-base.md) |
| 13 | Work modes | 1 | 3 | [tickets/M13-work-modes.md](tickets/M13-work-modes.md) |
| 14 | Signed releases | 0 | 3 | [tickets/M14-signed-releases.md](tickets/M14-signed-releases.md) |
| 15 | Guided novice mode | 7 | 7 | [tickets/M15-guided-novice-mode.md](tickets/M15-guided-novice-mode.md) |
| 16 | FolderSource | 3 | 2 | [tickets/M16-foldersource.md](tickets/M16-foldersource.md) |
| 17 | Heatmap and Sankey | 2 | 2 | [tickets/M17-heatmap-and-sankey.md](tickets/M17-heatmap-and-sankey.md) |
| 18 | VS Code theme importer | 0 | 4 | [tickets/M18-vs-code-theme-importer.md](tickets/M18-vs-code-theme-importer.md) |
| 19 | Terminal pane (optional) | 0 | 1 | [tickets/M19-terminal-pane-optional.md](tickets/M19-terminal-pane-optional.md) |
| 20 | Burn Icons (optional) | 0 | 8 | [tickets/M20-burn-icons-optional.md](tickets/M20-burn-icons-optional.md) |
| 21 | Public site | 0 | 5 | [tickets/M21-public-site.md](tickets/M21-public-site.md) |
| | **Total** | **113** | **273** | **386 tickets** |
<!-- /gen:ticket-index -->
