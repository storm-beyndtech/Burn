# 01 · Vision

## What it is

The Burn Workstation is where a Rugburn investigator opens a case and works through it the way a developer works through a codebase.

- **Layout:** a tree on the left, tabs in the middle, an inspector on the right, and a command palette over everything.
- **Content:** a case's files, wallets, receipts, notes and agent runs, shown as code, tables, Markdown, maps and charts.
- **Feel:** it should feel like Cursor or the Codex app, plus Obsidian's linked notes. Dense, quiet, fast, keyboard-first.
- **Look:** the KYLIE replay's. Burn evolves the replay's design language, case header, operation map and timeline into a workstation; it doesn't invent a new look (ADR-027).
- **Brain:** one knowledge graph that both agents and analysts trace through. A case opens on its map, and every view is a projection of the graph.

## Who it's for

1. **Rugburn investigators (Storm first).** They follow money, check receipts and write up findings.
2. **Agents.** They produce runs and observations that land in the case, and the Agent Ops mode shows what they cost and did.
3. **Contributors.** People who want to add a viewer, a theme or a chart without learning the whole app.
4. **Hiring managers.** The repo itself is a portfolio piece, so the structure has to be easy to read and defend.

## Goals

- **Fixed chrome, fluid workspace.** Three bars never change. Everything between them is one layout tree the user arranges (08-guardrails).
- **The knowledge graph is the brain, and the case map is the first thing you see.** Notes, entities, evidence, receipts and claims live in one typed index from M4. It is not a feature beside the others: Graph View, the operation map, the timeline, backlinks, pivots, the Inspector and the agent harness all read the same index, and nothing keeps a second copy. The graph's views land at M6, before any other real view, because a living, explorable case graph is what makes Burn worth a screenshot.
- **Automated and manual tracing, one brain.** The same workflows (funding backtrace, common-funder and timing clusters, timeline reconstruction) run as one-click pivots for an analyst and as budgeted harness tools for an agent (ADR-026). Their output lands in the graph as derived or hypothesis records with receipts, so an agent's trace is something an analyst can see, check and accept, and an analyst's trace is something an agent can extend.
- **Visualisation as second nature.** Reading the graph should feel like reading code in an editor: positions stay put while time, filters and selection change, so the analyst's mental map survives the investigation (09-visualization). Where a node sits is presentation, never evidence.
- **Verifiable by anyone.** Every chain fact is a receipt that `burn verify` re-checks against the chain, and a missing or unverifiable receipt shows as a gap (ADR-025).
- **Premium by default.** Tokens, density and motion rules are enforced by lint and tests, not by taste.
- **Small tickets.** Any ticket can be done by one agent in one sitting without understanding the whole system.
- **Real data shape.** Every screen is tested on fixtures that look like real cases, with long addresses, huge numbers and missing receipts.
- **Evidence discipline in the UI.** Observed, derived and hypothesis are always marked and never mixed. Missing receipts show up as gaps, never hidden.
- **Verifiable by anyone.** Every on-chain fact in a case is a receipt that `burn verify` can re-fetch from the chain and check (ADR-025).
- **Useful to experts, safe for novices.** Pivots, traces, the cost meter and the analyst log are there for experts. Start mode, plain-language explanations and a synthetic sample case are there for beginners.

## Non-goals for now

- A free-floating chat. Agents work through the harness, and their runs are a view in the case (ADR-026).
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

## What "done" looks like for v1 (milestones 1–15)

- Open the KYLIE case and land on its operation map, with the timeline under it and the knowledge graph one tab away, all in the replay's look.
- Run `burn verify` and see every receipt matched, mismatched or shown as a gap.
- Open the fixture case, browse the tree and open files in tabs.
- Read code, Markdown, JSON and CSV in three themes.
- Jump with Ctrl/Cmd-K and Ctrl/Cmd-P.
- Follow wikilinks and see backlinks.
- Arrange views freely (drag, split, hide, maximise, pop out) and get the same layout back after a reload.
- Explore the knowledge graph locally and globally, synced with the operation map.
- Replay the operation map and brush a time window that filters every view.
- Pivot to funders, siblings and timing in one click, save a trace, see its cost and the log entry.
- Let an agent trace a wallet through the harness, watch its run in the waterfall, and accept or reject what it proposes.
- Run the same investigation on Solana and Base.
- Switch between the five work modes, including Start for first-time users.
- Run the whole thing at 60fps on the 5k-node fixture.
