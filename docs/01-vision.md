# 01 · Vision

## What it is

Burn is the open-source, verifiable forensics workstation and agent harness for on-chain investigations. Analysts and AI agents open a case and work through it the way engineers work through a codebase, with every chain claim backed by a receipt anyone can re-verify via `burn verify`.

- **Layout:** a tree on the left, tabs in the middle, an inspector on the right, and a command palette over everything.
- **Content:** a case's files, wallets, receipts, transfers, notes, and agent runs, shown as code, tables, Markdown, maps, and charts.
- **Feel:** Cursor or Codex paired with Obsidian's linked notes. Dense, quiet, fast, keyboard-first.
- **Look:** the KYLIE replay's design language. Burn evolves the replay's case header, operation map, and timeline into a full workstation rather than inventing an unrelated aesthetic (ADR-027).
- **Brain:** one typed knowledge graph that both human investigators and budgeted MCP agents trace through. A case opens on its operation map, and every view is a projection of that graph.

## Who it's for

1. **Independent on-chain investigators and sleuths.** Analysts who trace hacks, rug pulls, and laundering networks and want portable, verifiable case bundles instead of static screenshots.
2. **Protocol security teams and audit firms.** Engineers responding to live exploits or reviewing suspicious flows who need reproducible evidence they can hand to exchanges, issuers, and governance.
3. **Trading desk risk ops and Incident Response (IR) teams.** Teams running high-volume wallet screening, funding-cluster analysis, and multi-analyst incident reviews.
4. **Autonomous security agents.** Budgeted, tier-limited MCP agents (ADR-026) whose observations and traces land in the same typed graph as human work, with every claim linked to a receipt and untrusted on-chain strings isolated.
5. **Open-source contributors.** Builders adding chain adapters, viewers, themes, or verification primitives to an open evidence standard.

## Open-core organization vision

Burn is built as a durable open-core security organization (**Burn by Rugburn**):

- **Open standard (Apache-2.0, this repo):** `burn-core`, `burn-cli` (`burn verify`), chain adapters with BYO RPC, and the local single-analyst workstation stay open source so nobody ever has to trust a black box to verify on-chain evidence.
- **Commercial cloud (Burn Cloud, separate private infrastructure):** Hosted Solana archive RPC and historical backfill indexing, proprietary Rugburn entity labels and cluster intelligence, managed continuous agent monitoring, multi-analyst team case rooms, and enterprise compliance/freeze exports fund long-term development without paywalling the verification layer.

## Goals

- **Verifiable by anyone.** Every on-chain fact in a case is a canonical hashed receipt in `receipts/` that `burn verify` re-checks locally and against live RPC. Missing or unreachable reads show as explicit gaps, never hidden as passes (ADR-025).
- **The knowledge graph is the brain, and the case map is the first thing you see.** Notes, entities, evidence, receipts, and claims live in one typed index from M4. Graph View, the operation map, the timeline, backlinks, pivots, the Inspector, and the agent harness all read the same index, and nothing keeps a second copy.
- **Automated and manual tracing, one brain.** The same workflows (funding backtrace, common-funder and timing clusters, timeline reconstruction) run as one-click pivots for an analyst and as budgeted MCP harness tools for an agent (ADR-026). Agent output lands in the graph as derived or hypothesis records with receipts, so an analyst can audit and promote an agent's trace, and an agent can extend an analyst's trace.
- **Evidence discipline in the UI.** Observed, derived, and hypothesis tiers are always marked and never mixed. Where a node sits on screen is presentation, never evidence.
- **Fixed chrome, fluid workspace.** Three bars never change. Everything between them is one dockview layout tree the user arranges (08-guardrails).
- **Visualisation as second nature.** Reading the graph should feel like reading code in an editor: positions stay put while time, filters, and selection change, so the analyst's mental map survives the investigation (09-visualization).
- **Premium by default.** Tokens, density, accessibility, and motion rules are enforced by lint and tests, not by taste.
- **Real data shape.** Every screen is tested on fixtures shaped like real incidents, with long addresses, huge decimal-string amounts, and missing receipts.
- **Small, reviewable tickets.** Any ticket can be executed cleanly by a contributor or coding agent without loading the entire repository into context.
- **Useful to experts, safe for novices.** Pivots, traces, the cost meter, and the analyst log serve experienced investigators; guided Start mode and a synthetic sample case onboard newcomers.

## Non-goals for the OSS v1 workstation

- A free-floating chat box. Agents work through the structured MCP harness, and their runs are inspectable views inside the case (ADR-026).
- Editing source code like a general-purpose IDE. Viewers are read-first; only analyst notes and case artifacts get edited.
- Multi-user real-time collaboration inside the local OSS desktop/web app (handled separately in Burn Cloud team workspaces).
- A public plugin marketplace before internal registries stabilize.

## Why from scratch

An earlier prototype lived in an OpenCode fork (a 33-package Bun/Turbo monorepo using SolidJS, Kobalte, and Electron). We rebuilt cleanly from scratch for four engineering reasons:

1. **Framework mismatch.** The interactive replay and visualization stack are React (Radix, cmdk, dockview, sigma, visx); maintaining a SolidJS fork turned every port into a rewrite.
2. **Wrong base product.** OpenCode is a chat-first coding agent, whereas forensics requires an evidence-first workspace with strict receipts and visual graph projections.
3. **Excess foreign context.** Inheriting 33 upstream packages introduced foreign conventions and slowed iteration.
4. **No layout fence.** Without explicit workspace guardrails, panels drifted across tasks.

### What we carried forward

- The portable case format (`BURN-CASE-FORMAT.md`).
- Renderer discipline (build the graph once, theme-aware redraw, reduced motion).
- Folder and draft state machines with tests.
- Core case and workspace data models.

We credit OpenCode for ideas carried over and record all provenance in `docs/intake/` and `NOTICE.md`.

## What "done" looks like for v1 (milestones 1 to 15)

- Open the KYLIE case (or any `burn fetch` case folder) and land on its operation map, with the timeline under it and the knowledge graph one tab away.
- Run `burn verify` against live Solana RPC or `--offline` and see every receipt matched, mismatched, or reported as a gap.
- Run budgeted MCP agent traces (`crates/burn-mcp`, M10) that write verifiable derived/hypothesis claims into the shared graph.
- Browse case folders, open files in tabs, read code, Markdown, JSON, and CSV across themes, and jump with Ctrl/Cmd-K and Ctrl/Cmd-P.
- Follow wikilinks, inspect backlinks and claim tiers in the Inspector, and arrange views freely (drag, split, hide, maximise, pop out) with persistent layouts.
