# 10 · Milestones

Storm agreed the order of 1–3, and that stays the same.

| Milestones | What they build |
|---|---|
| 4 | The knowledge-graph index, so every later view is built on it |
| 5–9 | Icons, commands, the fluid layout, viewers and the Inspector. Commands come before the fluid layout, because every layout action is a command |
| 10–16 | The graph and chart views over the index |
| 17 | Analyst workflows |
| 18 | Work modes |
| 19 | The guided novice mode |
| 20–23 | Local folders and the desktop |
| 24 and 25 | Optional |

**Changed in this revision:**
- **Commands and palette** moved from 8 to 6, and **fluid layout** took 7, replacing "Dock and openers".
- **Viewers** moved from 7 to 8.
- The **link index** moved from 9 into the knowledge graph at 4.
- **Graph View** is new at 11, so everything after it shifts by one.
- **Analyst workflows** (17) and **guided novice mode** (19) are new.
- **Work modes** moved from 16 to 18.
- The **Icon atom and icon registry** moved from 5 to 3, because the M3 StatusBarItem uses Icon. Material file icons stay in 5.
- The **Kbd atom** moved from 6 to 5, because the M5 Menu uses it.
- The generator now fails if a component or ticket depends on something from a later milestone (chrome rows excepted; see 05-components).

A milestone is a group of tickets. One ticket is one PR (the only exception is M1, which ships as one PR through BRIEF-01; inside it, a ticket starts once its prerequisites are done and verified locally in the same change, per 12-agent-rules).

A milestone is closed when:
1. all its tickets meet the Definition of Done ([11-task-catalog](11-task-catalog.md#definition-of-done));
2. the milestone's screenshots are re-baselined and reviewed by Storm on the Vercel preview (M1 has no UI and uses the staged M1 DoD);
3. `docs/` is updated if anything changed, with an ADR if a decision changed.

Within a milestone, the order is setup tickets (configs, registries, schemas), then component tickets in inventory order, then wiring tickets. Each ticket's "Depends on" line is the source of truth.

| M | Milestone | What lands | Optional? |
|---|---|---|---|
| 1 | Repo skeleton | Empty monorepo with lint, typecheck, tests, CI and the handbook. Covered by BRIEF-01 as one PR (the only multi-ticket PR). | no |
| 2 | Chrome, tokens, workshop, workspace host | Design tokens, Storybook workshop, boundary lint, fixed chrome (title, activity and status bars) and one dockview Workspace in the default arrangement with placeholder views. | no |
| 3 | Themes | Theme schema, five built-in themes, live switching with no remount, contrast and coverage tests, plus the Icon atom and icon registry (Lucide) the status bar needs. | no |
| 4 | Case model, knowledge graph, fixtures | Framework-free case model, the typed knowledge-graph index (extractors, worker build, incremental updates, query API, unresolved links) and seeded real-shape fixtures; the prepared-case v2 import (ADR-021) and the `packages/sources` package for I/O adapters (ADR-022). | no |
| 5 | Icons and Explorer | Material file icons and the file-icon theme, the first interactive atoms and molecules (Kbd included), the views registry and the Explorer view. | no |
| 6 | Commands and palette | Command registry, keybindings, context keys, Ctrl/Cmd-K and Ctrl/Cmd-P, the Search view. | no |
| 7 | Fluid layout | Every view draggable, splittable, stackable, collapsible to the activity bar, maximisable, floatable and poppable; layout envelope per case and mode with migrations; a command and keybinding for every layout action. | no |
| 8 | Viewers v1 | Code, Markdown, JSON, CSV and image viewers, the domain display atoms, DataTable. | no |
| 9 | Inspector, wikilinks, claims | Inspector and Entities views, wikilinks rendered from the index, claims with tiers kept separate, the Unresolved view. | no |
| 10 | Projections and shared selection | Operation and timeline projections over the knowledge graph, and one selection store every view reads. | no |
| 11 | Graph View | Obsidian-style knowledge graph: local and global, filters by kind, tier, confidence and time, colour groups, shared selection with the map. | no |
| 12 | Operation map | sigma.js operation map over the same index, with replay and a perf harness. | no |
| 13 | Timeline | visx timeline with brushing into the shared time window. | no |
| 14 | Heatmap | Activity heatmap with a sequential token ramp and cell selection. | no |
| 15 | Sankey | Value flow with lamport-exact reconciliation. | no |
| 16 | Agent-request waterfall | Agent and API call timing, cost and result per call, from agent-runs.jsonl, plus the Runs view. | no |
| 17 | Analyst workflows | CaseSource write and rename, one-click pivots, saved queries, repeatable traces, the credit cost meter, the analyst log, and claim-to-receipt audits. | no |
| 18 | Work modes | Investigate, Review, Publish and Agent Ops as layout presets, with a mode-swap acceptance test. | no |
| 19 | Guided novice mode | Start mode: paste a wallet or token, guided first pass, plain-language explanations, next-step empty states, synthetic sample case, glossary. | no |
| 20 | FolderSource | Open a local case folder in the browser with the File System Access API, built on the M4 folder adapter in `packages/sources`. | no |
| 21 | VS Code theme importer | Map VS Code colour themes onto our tokens and bundle four more themes. | no |
| 22 | Tauri desktop | Tauri 2 wrapper, native folder access, custom title bar, native popout windows. | no |
| 23 | Signed releases | Code signing, auto-update, changesets, SBOM, release workflow. | no |
| 24 | Terminal pane (optional) | xterm.js in a dock group, only if a real use shows up. | yes |
| 25 | Burn Icons (optional) | Our own ~42-icon set on a strict grid, generated into a React package and swapped in via the registry. | yes |

## What each milestone gives you to show

| After | You can demo |
|---|---|
| M3 | The finished-looking chrome and Workspace in five themes, with the workshop |
| M4 | The knowledge-graph index answering queries on the fixture, with benchmarks |
| M7 | Drag, split, hide, maximise and pop out any view, reload, and get it all back |
| M9 | Linked notes, claims with tiers kept apart, an Inspector driven by selection |
| M11 | The Obsidian-style knowledge graph, local and global, synced with selection |
| M12 | The operation map replaying on a real-shape case at 60fps, synced with the graph |
| M17 | Pivot from a wallet to its siblings in one click, save it as a trace, see the cost and the log |
| M19 | A first-time user pastes a wallet and gets a guided, explained first pass |
| M23 | A signed desktop app with auto-update and native popout windows |
