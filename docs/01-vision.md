# 01 · Vision

## What it is

The Burn Workstation is where a Rugburn investigator opens a case and works through it the way a developer works through a codebase.

- **Layout:** a tree on the left, tabs in the middle, an inspector on the right, and a command palette over everything.
- **Content:** a case's files, wallets, receipts, notes and agent runs, shown as code, tables, Markdown, maps and charts.
- **Feel:** it should feel like Cursor or the Codex app, plus Obsidian's linked notes. Dense, quiet, fast, keyboard-first.

## Who it's for

1. **Rugburn investigators (Storm first).** They follow money, check receipts and write up findings.
2. **Agents.** They produce runs and observations that land in the case, and the Agent Ops mode shows what they cost and did.
3. **Contributors.** People who want to add a viewer, a theme or a chart without learning the whole app.
4. **Hiring managers.** The repo itself is a portfolio piece, so the structure has to be easy to read and defend.

## Goals

- **Fixed chrome, fluid workspace.** Three bars never change. Everything between them is one layout tree the user arranges (08-guardrails).
- **A knowledge graph at the core.** Notes, entities, evidence and claims live in one typed index from M4. The graph, the map, backlinks and pivots are all views of it.
- **Premium by default.** Tokens, density and motion rules are enforced by lint and tests, not by taste.
- **Small tickets.** Any ticket can be done by one agent in one sitting without understanding the whole system.
- **Real data shape.** Every screen is tested on fixtures that look like real cases, with long addresses, huge numbers and missing receipts.
- **Evidence discipline in the UI.** Observed, derived and hypothesis are always marked and never mixed. Missing receipts show up as gaps, never hidden.
- **Useful to experts, safe for novices.** Pivots, traces, the cost meter and the analyst log are there for experts. Start mode, plain-language explanations and a synthetic sample case are there for beginners.

## Non-goals for now

- Chat panels or agent sessions inside the app. Agents write to the case folder, and we show the results.
- Editing code like an IDE. Viewers are read-first, and only notes get edited.
- Multi-user or real-time collaboration.
- A plugin marketplace. Registries are internal APIs first.

## Why from scratch

The current attempt lives in the OpenCode fork (`Downloads\burn-release` on Storm's PC). It's a 33-package Bun/Turbo monorepo built with SolidJS, Kobalte and Electron, and our work there is about 1,900 lines in `packages/app/src/burn/` plus site and docs changes. It drifts for four reasons:

1. **Framework mismatch.** The read-only preview is React (Radix, cmdk, react-resizable-panels, sigma) and the fork is SolidJS, so every port is a rewrite. Each rewrite invites new layout.
2. **Wrong base product.** OpenCode is a chat-first coding agent, and our own `BURN-DESIGN.md` told agents to use its session frame.
3. **Too much foreign context.** With 33 packages and upstream's AGENTS.md files, agents learn their conventions instead of ours.
4. **No fence.** Nothing defined which regions exist, so each task added panels.

### What we keep

- The case format (`BURN-CASE-FORMAT.md`).
- The renderer rules (build the graph once, theme-aware redraw, reduced motion).
- The folder and draft state machines with their tests.
- The data models from rugburn-client (`case-model.ts`, `workspace-model.ts`, `workstation-view.ts`, `case-contract.test.ts`).
- The local pairing know-how.

We credit OpenCode for any idea we carry over.

## What "done" looks like for v1 (milestones 1–19)

- Open the fixture case, browse the tree and open files in tabs.
- Read code, Markdown, JSON and CSV in five themes.
- Jump with Ctrl/Cmd-K and Ctrl/Cmd-P.
- Follow wikilinks and see backlinks.
- Arrange views freely (drag, split, hide, maximise, pop out) and get the same layout back after a reload.
- Explore the knowledge graph locally and globally, synced with the operation map.
- Replay the operation map and brush a time window that filters every view.
- Pivot to funders, siblings and timing in one click, save a trace, see its cost and the log entry.
- Read the agent-run waterfall.
- Switch between the five work modes, including Start for first-time users.
- Run the whole thing at 60fps on the 5k-node fixture.
