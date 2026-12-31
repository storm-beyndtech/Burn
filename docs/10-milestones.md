# 10 · Milestones

Storm agreed the order of 1–3. On 8 December 2026 Storm accepted [ADR-025](adr/ADR-025-rust-core-receipts-chain-adapters.md), [ADR-026](adr/ADR-026-agent-harness-mcp.md) and [ADR-027](adr/ADR-027-replay-is-the-reference.md) and the milestone order that goes with them, with one change made the same day: the knowledge graph's views come first, because the graph is the system's brain and its first visual (01-vision).

The order follows four rules:

1. **Lead with the replay's identity.** M2 already ports the replay's tokens and chrome, so the first screen looks like Rugburn, not like a generic IDE.
2. **The knowledge graph is the first visual.** Graph View, the operation map and the timeline land together at M6, as three projections of one index.
3. **Prove the promise early.** `burn verify` re-checks every receipt at M5.
4. **Automated and manual tracing share one brain.** The harness (M10) and the workflows (M11) query the same index the views draw, so whatever an agent finds, an analyst can see and check.

| Milestones | What they build |
|---|---|
| 2 | Tokens reconciled with the replay, the workshop, the ticket-scope check, and the replay's chrome around one Workspace |
| 3 | The replay as the reference: intake and captures for every component in scope, and the three replay themes |
| 4 | The knowledge-graph index (the system brain) and the case-format schema the Rust core shares |
| 5 | The Rust core and `burn verify` |
| 6 | **Graph View, the operation map and the timeline**, ported from the replay with spatial continuity |
| 7 | Commands, the palette, the Explorer and the fluid layout |
| 8 | The desktop app, which verifies local cases |
| 9 | The Inspector, claims and viewers |
| 10–12 | The agent harness, automated and analyst workflows, and Base as the second chain |
| 13–18 | Work modes, signed releases, the novice mode, browser folders, heatmap and Sankey, the theme importer |
| 19 and 20 | Optional |
| 21 | The public site: front page, docs and waitlist |

**Changed in this revision (8 December 2026):**
- The order is the one Storm accepted in the milestone proposal: map and timeline right after verify, desktop at 8, the harness at 10, workflows at 11, the second chain at 12. An earlier draft of this page had moved them later; that draft is withdrawn.
- **Graph View** moved from the end of the plan to 6, beside the map and the timeline. The views registry and the view-state store moved with it, because the first real views need them.
- **The token reconciliation and the replay chrome port** moved into M2 (BW-02-13, BW-02-14), so M2 ends looking like the replay.
- **Icons, Explorer, commands and fluid layout** are one milestone at 7, as accepted.
- **Viewers and the Inspector** are one milestone at 9.
- **The second chain is Base** ([ADR-028](adr/ADR-028-second-chain-base.md)); M12 opens with a benchmark that confirms it.
- M1 and M2 ticket IDs are unchanged apart from the two new M2 tickets at the end. Later IDs were renumbered by the generator, and every reference in the handbook was updated with them.

**The path to M10 (18 December 2026, [ADR-040](adr/ADR-040-the-path-to-m10.md)).** M5, M6 and M10 are built in full. M7, M8 and M9 each ship in two parts: part 1 holds the tickets M10 needs and ships before it; part 2 ships after M10, before M11. The order of work is M5, M6, M7 part 1, M8 part 1, M9 part 1, M10, then the part 2s. Each milestone's ticket file lists its part 1.

A milestone is a group of tickets, shipped from a milestone branch as **one pull request**, or as more than one when Storm asks for an early merge; a pull request never mixes two milestones. Each commit in it belongs to exactly one ticket: its subject names the ticket ID, and it touches only that ticket's files. The ticket-scope check (BW-02-12) enforces this commit by commit (see 12-agent-rules). Inside a milestone, a ticket starts once its prerequisites from the same milestone are committed and verified on the branch.

A milestone is closed when:
1. all its tickets meet the Definition of Done ([11-task-catalog](11-task-catalog.md#definition-of-done));
2. the milestone's screenshots are re-baselined and reviewed by Storm on the Vercel preview (M1 has no UI and uses the staged M1 DoD);
3. `docs/` is updated if anything changed, with an ADR if a decision changed.

Within a milestone, the order is setup tickets (configs, registries, schemas), then component tickets in inventory order, then wiring tickets. Each ticket's "Depends on" line is the source of truth.

<!-- gen:milestones -->
| M | Milestone | What lands | Optional? |
|---|---|---|---|
| 1 | Repo skeleton | Empty monorepo with lint, typecheck, tests, CI and the handbook. Covered by BRIEF-01 as one PR. | no |
| 2 | Chrome, tokens, workshop, workspace host | Design tokens reconciled with the replay (Burn Dark default, ember `#ff751a`, the replay fonts), Storybook workshop, boundary lint, the ticket-scope check, and the fixed chrome ported from the replay (title, activity and status bars) around one dockview Workspace in the default arrangement with placeholder views (ADR-027). | no |
| 3 | Themes and reference intake | Theme schema, the three replay themes (Burn Dark, Rugburn Dark, Rugburn Light), live switching with no remount, contrast and coverage tests, the Icon atom and icon registry (Lucide) the status bar needs, and the replay reference: intake notes and reference captures for every component in scope (ADR-027). | no |
| 4 | Case model and knowledge graph | Framework-free case model and the knowledge graph: the typed index that is the system brain (extractors, worker build, incremental updates, query API, unresolved links), seeded real-shape fixtures, the prepared-case v2 import (ADR-021), the `packages/sources` package for I/O adapters (ADR-022), and the case-format JSON Schema shared with the Rust core (ADR-025). | no |
| 5 | Rust core and burn verify | Cargo workspace, receipts and canonical hashing, the ChainAdapter trait, the receipt cache, the Solana adapter, the case-folder writer, and the `burn fetch` and `burn verify` commands, ending with a verify run on the approved public KYLIE subset (ADR-025). | no |
| 6 | Knowledge-graph views | The first visual milestone: Graph View, the operation map and the timeline, all projections of the one knowledge-graph index, ported from the replay with spatial continuity (09-visualization). One selection store every view reads, the views registry, the sigma skin, layout worker and shared camera controls, replay, brushing and perf harnesses (ADR-019, ADR-027). | no |
| 7 | Commands, Explorer and fluid layout | File icons and the Explorer, the command registry, keybindings, context keys, Ctrl/Cmd-K and Ctrl/Cmd-P, the Search view, and the fluid layout: every view draggable, splittable, stackable, collapsible to the activity bar, maximisable, floatable and poppable, with a layout envelope per case and mode and a command for every layout action. | no |
| 8 | Desktop | Tauri 2 wrapper, native folder access, custom title bar, native popout windows, and `burn verify` from the app (ADR-012, ADR-025). | no |
| 9 | Inspector, claims and viewers | Code, Markdown, JSON, CSV and image viewers, the domain display atoms, DataTable, the Inspector and Entities views, wikilinks rendered from the index, claims with tiers kept separate, receipts with their verify status, and the Unresolved view. | no |
| 10 | Agent harness | Burn's core as an MCP server, so agents trace through the same knowledge graph analysts see: run budgets and capabilities, proposals that never become observed records on their own, the run log with its waterfall and Runs views, and a prompt-injection test suite (ADR-026). | no |
| 11 | Automated and analyst workflows | Funding backtrace, common-funder and timing clusters and timeline reconstruction as core workflows that both agents (as harness tools) and analysts (as one-click pivots) run, with tiered, receipt-backed output; CaseSource write and rename, saved queries, repeatable traces, the credit cost meter, the analyst log and claim-to-receipt audits. | no |
| 12 | Second chain: Base | The EVM adapter on the same ChainAdapter trait, Base first (ADR-028), with a confirmation benchmark and a parity test so one investigation flow, map and verify run work on Solana and Base. | no |
| 13 | Work modes | Investigate, Review, Publish and Agent Ops as layout presets, with a mode-swap acceptance test. | no |
| 14 | Signed releases | Code signing, auto-update, changesets, SBOM, release workflow. | no |
| 15 | Guided novice mode | Start mode: paste a wallet or token, guided first pass, plain-language explanations, next-step empty states, synthetic sample case, glossary. | no |
| 16 | FolderSource | Open a local case folder in the browser with the File System Access API, built on the M4 folder adapter in `packages/sources`. | no |
| 17 | Heatmap and Sankey | Activity heatmap with a sequential token ramp and cell selection, and value flow reconciled exactly in base units (lamports or wei). | no |
| 18 | VS Code theme importer | Map VS Code colour themes onto our tokens, bundle four more themes, and port Catppuccin Mocha and Latte. | no |
| 19 | Terminal pane (optional) | xterm.js in a dock group, only if a real use shows up. | yes |
| 20 | Burn Icons (optional) | Our own ~42-icon set on a strict grid, generated into a React package and swapped in via the registry. | yes |
| 21 | Public site | The front page, the docs, the build log and the waitlist as static source in `apps/site` (ADR-037), served at burn.rugburn.io. | no |
<!-- /gen:milestones -->

## What each milestone gives you to show

| After | You can demo |
|---|---|
| M2 | The workstation frame in the replay's look: Burn Dark, the replay's fonts and title bar, around a working dockview Workspace |
| M3 | The replay's components in the workshop, in three themes, each matched against its reference capture |
| M4 | The knowledge-graph index answering queries on the fixture, with benchmarks |
| M5 | **`burn verify` re-checks every receipt in the public KYLIE subset against Solana and reports matches and gaps** |
| M6 | **The KYLIE knowledge graph, operation map and timeline on Burn's own stack: one selection across all three, positions that stay put while time and filters change, at 60fps** |
| M7 | Open anything with Ctrl/Cmd-K; drag, split, hide, maximise and pop out any view, reload, and get it all back (part 2; part 1 adds only the command and openers registries) |
| M8 | A desktop app that opens a local case and verifies it (part 2; part 1 adds the receipt components) |
| M9 | Part 1: claims with tiers kept apart, receipts with their verify status, an Inspector driven by selection. Part 2: linked notes and the file viewers |
| M10 | An agent of your choice traces a wallet through Burn, every step budgeted, receipt-backed and reviewable, and the trace appears in the graph |
| M11 | One-click funding backtrace, clusters and timeline reconstruction, run by an analyst or an agent, with tiers kept honest |
| M12 | The same investigation flow, map and verify run on Base |
| M14 | A signed desktop app with auto-update and native popout windows |
| M15 | A first-time user pastes a wallet and gets a guided, explained first pass |
