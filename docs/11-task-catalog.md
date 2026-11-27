# 11 · Task catalog

Every milestone is split into tickets, each with one component or one concern. The ticket files live in [tickets/](tickets/), one per milestone.

- **Component tickets** (`BW-MM-Cnn`) build one component from [05-components](05-components.md). They're generated from the inventory, so they all share the same files, acceptance and out-of-scope rules.
- **Concern tickets** (`BW-MM-nn`) cover one non-component job: a config, a registry, an indexer step, a layout action, a skin, a test harness or wiring.

The generator gives concern tickets stable keys in `gen/tickets.py` and turns them into IDs, so renumbering never breaks a "Depends on" line.

## How to take a ticket

1. Pick a ticket whose "Depends on" items are all merged (or, inside M1's single PR, done and verified locally; see 12-agent-rules).
2. Create the branch `bw-MM-nn-slug`.
3. Touch only the files listed, plus `docs/intake/*.md` and, if the ticket changes dependencies, `pnpm-lock.yaml`. The ticket-scope check (BW-02-12) fails the PR otherwise.
4. Meet the ticket's acceptance checks and the Definition of Done below.
5. Open a PR titled `BW-MM-nn: <title>` using the PR template.

If the ticket turns out to be wrong (missing a file, a dependency or a token), stop and open a PR to the ticket file first. Don't work around it.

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
4. **Themes:** for UI, it looks right in all five built-in themes, and the theme coverage test passes.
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
12. **Preview:** the Vercel preview link is in the PR, plus screenshots at 1440px and 390px for UI.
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

| M | Milestone | Component tickets | Concern tickets | File |
|---|---|---|---|---|
| 1 | Repo skeleton | 0 | 6 | [tickets/M01-repo-skeleton.md](tickets/M01-repo-skeleton.md) |
| 2 | Chrome, tokens, workshop, workspace host | 6 | 12 | [tickets/M02-chrome-tokens-workshop-workspace-host.md](tickets/M02-chrome-tokens-workshop-workspace-host.md) |
| 3 | Themes | 5 | 9 | [tickets/M03-themes.md](tickets/M03-themes.md) |
| 4 | Case model, knowledge graph, fixtures | 0 | 16 | [tickets/M04-case-model-knowledge-graph-fixtures.md](tickets/M04-case-model-knowledge-graph-fixtures.md) |
| 5 | Icons and Explorer | 18 | 4 | [tickets/M05-icons-and-explorer.md](tickets/M05-icons-and-explorer.md) |
| 6 | Commands and palette | 6 | 5 | [tickets/M06-commands-and-palette.md](tickets/M06-commands-and-palette.md) |
| 7 | Fluid layout | 4 | 13 | [tickets/M07-fluid-layout.md](tickets/M07-fluid-layout.md) |
| 8 | Viewers v1 | 17 | 3 | [tickets/M08-viewers-v1.md](tickets/M08-viewers-v1.md) |
| 9 | Inspector, wikilinks, claims | 15 | 3 | [tickets/M09-inspector-wikilinks-claims.md](tickets/M09-inspector-wikilinks-claims.md) |
| 10 | Projections and shared selection | 0 | 4 | [tickets/M10-projections-and-shared-selection.md](tickets/M10-projections-and-shared-selection.md) |
| 11 | Graph View | 7 | 8 | [tickets/M11-graph-view.md](tickets/M11-graph-view.md) |
| 12 | Operation map | 2 | 2 | [tickets/M12-operation-map.md](tickets/M12-operation-map.md) |
| 13 | Timeline | 3 | 1 | [tickets/M13-timeline.md](tickets/M13-timeline.md) |
| 14 | Heatmap | 1 | 1 | [tickets/M14-heatmap.md](tickets/M14-heatmap.md) |
| 15 | Sankey | 1 | 1 | [tickets/M15-sankey.md](tickets/M15-sankey.md) |
| 16 | Agent-request waterfall | 4 | 2 | [tickets/M16-agent-request-waterfall.md](tickets/M16-agent-request-waterfall.md) |
| 17 | Analyst workflows | 8 | 9 | [tickets/M17-analyst-workflows.md](tickets/M17-analyst-workflows.md) |
| 18 | Work modes | 1 | 3 | [tickets/M18-work-modes.md](tickets/M18-work-modes.md) |
| 19 | Guided novice mode | 7 | 7 | [tickets/M19-guided-novice-mode.md](tickets/M19-guided-novice-mode.md) |
| 20 | FolderSource | 3 | 2 | [tickets/M20-foldersource.md](tickets/M20-foldersource.md) |
| 21 | VS Code theme importer | 0 | 3 | [tickets/M21-vs-code-theme-importer.md](tickets/M21-vs-code-theme-importer.md) |
| 22 | Tauri desktop | 0 | 4 | [tickets/M22-tauri-desktop.md](tickets/M22-tauri-desktop.md) |
| 23 | Signed releases | 0 | 3 | [tickets/M23-signed-releases.md](tickets/M23-signed-releases.md) |
| 24 | Terminal pane (optional) | 0 | 1 | [tickets/M24-terminal-pane-optional.md](tickets/M24-terminal-pane-optional.md) |
| 25 | Burn Icons (optional) | 0 | 8 | [tickets/M25-burn-icons-optional.md](tickets/M25-burn-icons-optional.md) |
| | **Total** | **108** | **130** | **238 tickets** |
