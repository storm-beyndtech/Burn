# 15 · Defend it

## The pitch (30 seconds)

"Burn is the open-source, verifiable forensics workstation and agent harness for Solana, built like Cursor + Git for on-chain investigations. At the bottom is an Apache-2.0 Rust core (`burn-core`, `burn-chain-solana`, `burn-cli`, `unsafe_code = "forbid"`) that turns Solana RPC reads into canonical hashed receipts and transfer tables so anyone can independently re-check every claim locally and against live RPC with `burn verify`. Above that sits one typed knowledge graph of wallets, transactions, receipts, notes, observations, and claims with strict evidence tiers (`observed`, `derived`, `hypothesis`). Human investigators and budgeted, tier-limited MCP agents (ADR-026) trace through the exact same graph, with untrusted on-chain metadata isolated from agent instructions. Every view in the fluid React/TypeScript workspace (operation map, Obsidian-style graph, timeline, Inspector, charts) shares one index and one selection store, so nothing can disagree. The verification standard and local workstation stay Apache-2.0; commercial revenue comes from Burn Cloud (hosted archive RPC, proprietary Rugburn entity intelligence, continuous agent monitoring, and team workspaces)."

## The longer story (2 minutes, in order)

1. **Problem.** On-chain forensics is stuck between closed "trust-me" enterprise dashboards behind six-figure contracts and static social threads nobody can programmatically re-verify. Meanwhile, naive AI sleuth wrappers hallucinate links and get prompt-injected by attacker-controlled token metadata.
2. **Verification moat first.** We built a Rust receipt core (`crates/burn-core`, `crates/burn-chain-solana`, `crates/burn-cli`) so every on-chain fact in a case folder has a canonical digest and raw response bytes. Running `burn verify` re-checks local integrity and live RPC agreement; unavailable reads surface as explicit gaps, never silent passes.
3. **One brain for humans and agents.** One typed knowledge graph (`packages/case-model`) stores entities, receipts, notes, and tiered claims. One-click analyst pivots and budgeted MCP agent tools (ADR-026) read and write the exact same index, keeping every agent claim auditable and reversible.
4. **Workstation architecture.** Strict layer boundaries enforced by CI, a framework-free case model behind `CaseSource`, and one fluid dockview layout tree where every view shares a single selection store. The same UI runs on fixtures, local case folders, desktop builds, and Burn Cloud APIs.
5. **Design system & quality gates.** Token-first CSS Modules (zero arbitrary Tailwind drift), Storybook 10 visual regression, boundary lint, performance budgets on 5k/20k fixtures, license allowlists, and ticket-scope checks in CI.
6. **Open-core business model.** Open-sourcing `burn-core`, `burn verify`, and the local workstation drives bottom-up adoption and establishes Burn's case bundle as the evidence standard; Burn Cloud monetizes hosted archive RPC throughput, Rugburn's proprietary cluster/entity intelligence, continuous agent ops, and multi-analyst team rooms.
7. **Execution discipline.** Rebuilt cleanly from an earlier SolidJS/OpenCode fork after measuring framework and product drift (01-vision). Shipped through M9 part 1 (15 merged PRs) via small, bounded tickets with automated conformance checks.

## ADRs

| ADR | Decision |
|---|---|
| [001](adr/ADR-001-react-vite-web-first.md) | React 19 + TypeScript + Vite, web first |
| [002](adr/ADR-002-pnpm-turbo-biome.md) | pnpm workspaces + Turborepo + Biome |
| [003](adr/ADR-003-dockview.md) | dockview for the dock (partly superseded by 018) |
| [004](adr/ADR-004-codemirror-shiki.md) | CodeMirror 6 + Shiki over Monaco |
| [005](adr/ADR-005-radix-css-modules.md) | Radix primitives + CSS Modules over Tailwind/installed shadcn |
| [006](adr/ADR-006-icons.md) | Lucide + Material file icons behind our registry, Burn Icons later |
| [007](adr/ADR-007-tokens.md) | Our own token build over Style Dictionary |
| [008](adr/ADR-008-storybook-workshop.md) | Storybook 10 as workshop with local visual regression |
| [009](adr/ADR-009-sigma-graphology.md) | sigma.js + graphology for the graph (the map until ADR-044) |
| [010](adr/ADR-010-visx-d3.md) | visx + d3 for charts, ECharts as fallback |
| [011](adr/ADR-011-zustand-selection.md) | zustand for the shared selection store |
| [012](adr/ADR-012-tauri.md) | Tauri 2 over Electron for desktop |
| [013](adr/ADR-013-case-model-zod.md) | Framework-free case model with zod and CaseSource |
| [014](adr/ADR-014-boundaries.md) | dependency-cruiser + Biome for boundaries |
| [015](adr/ADR-015-cmdk-palette.md) | cmdk for the palette, one command registry |
| [016](adr/ADR-016-react-arborist.md) | react-arborist for the tree |
| [017](adr/ADR-017-tanstack-table.md) | TanStack Table + Virtual for tables |
| [018](adr/ADR-018-fluid-layout.md) | Fluid layout: one dockview tree for the whole workspace |
| [019](adr/ADR-019-knowledge-graph.md) | Typed knowledge-graph index in case-model from M4 |
| [020](adr/ADR-020-case-folder-files.md) | Analyst work as plain files in the case folder |
| [021](adr/ADR-021-case-format-mapping.md) | Prepared-case v2 maps onto the new case types, which are spelled out |
| [022](adr/ADR-022-sources-package.md) | I/O adapters live in packages/sources; case-model stays pure |
| [023](adr/ADR-023-test-stack.md) | Vitest, Testing Library, jsdom and Playwright |
| [024](adr/ADR-024-licence-and-provenance.md) | Apache-2.0, and an intake note with provenance for anything brought in |
| [025](adr/ADR-025-rust-core-receipts-chain-adapters.md) | A Rust core turns chain data into receipts that `burn verify` re-checks |
| [026](adr/ADR-026-agent-harness-mcp.md) | Burn is an agent harness over MCP; agents are budgeted, tier-limited and reviewable |
| [027](adr/ADR-027-replay-is-the-reference.md) | The KYLIE replay is the reference implementation; tickets port and harden it |
| [028](adr/ADR-028-second-chain-base.md) | Base is the second chain; a benchmark confirms it against stated thresholds |
| [029](adr/ADR-029-case-format-json-schema.md) | The case-format JSON Schema is generated from zod and checked with ajv; amounts are written as decimal strings |
| [030](adr/ADR-030-outside-code-is-studied-not-copied.md) | Outside code is studied, not copied; only Storm's own code, dependencies and unchanged licensed assets come in |
| [031](adr/ADR-031-case-folder-conventions-and-graph-semantics.md) | What the knowledge graph reads in a case folder (Burn's and real vaults' conventions), how names resolve and what edges mean |
| [032](adr/ADR-032-identity-and-coverage.md) | Records, transactions and transfers have durable keys, repeated transfers stay distinct or are flagged, and evidence answers state their coverage |
| [040](adr/ADR-040-the-path-to-m10.md) | M5, M6 and M10 in full; M7, M8 and M9 ship in two parts, with the parts M10 needs before it and the rest after |
| [041](adr/ADR-041-unicode-licence-allowed.md) | Unicode-3.0 joins MIT, ISC, Apache-2.0 and BSD as an allowed licence (ICU and `unicode-ident` need it) |
| [042](adr/ADR-042-receipts-in-the-case-folder.md) | Receipts live in `receipts/` as a `Receipt` file and the response bytes, named by canonical digest; fetched transfers become transfer tables |
| [043](adr/ADR-043-unlicense-allowed.md) | The Unlicense joins the allowed licences (visx needs it through `robust-predicates`) |
| [044](adr/ADR-044-the-case-map.md) | The case map draws on the replay's own canvas, and a case opens on it |
| [045](adr/ADR-045-launches-and-the-crew-view.md) | The index reads launch lists, and the campaign view looks upstream for the wallet that pays for a crew's launches |
| [046](adr/ADR-046-imported-evm-cases.md) | A traced EVM case can be imported and read before the EVM adapter exists; every transfer keeps its hash, and `burn verify` stays Solana |
| [047](adr/ADR-047-our-own-file-tree-and-glyphs.md) | The file tree is our own code, and files take Seti's icons in colours a theme sets (supersedes 016 and half of 006) |
| [048](adr/ADR-048-one-surface-for-notes.md) | Notes are read, and later edited, on one CodeMirror page (drops Shiki from 004) |
| [049](adr/ADR-049-our-own-table.md) | The data table is our own code (supersedes 017) |

## Questions you'll get, and short answers

- **Why should anyone trust Burn over Chainalysis, TRM, or an AI crypto sleuth?**
  - Closed vendors sell "trust-me" labels; AI wrappers hallucinate wallet links. Burn sells verify-it-yourself case bundles: every chain fact is backed by a canonical receipt that `burn verify` re-checks locally and against your own Solana RPC.
- **How do you stop AI agents from hallucinating or getting prompt-injected by on-chain data?**
  - Per ADR-026, agents operate over a budgeted, tier-limited MCP harness. They cannot assert `observed` facts without a `burn-core` receipt, their inferences land as reviewable `derived` or `hypothesis` records, and attacker-controlled on-chain strings (token names, memos, metadata) are strictly isolated as untrusted data.
- **If the workstation and `burn verify` are Apache-2.0, how does this become a real business?**
  - Open-core. Making the verification standard and local workstation Apache-2.0 drives industry adoption and zero-trust credibility. Burn Cloud monetizes what teams cannot run cheaply themselves: hosted Solana archive RPC and historical backfill indexing, Rugburn's proprietary entity/cluster intelligence, continuous 24/7 agent monitoring, multi-analyst team rooms, and IR forensics sprints.
- **Why a knowledge graph and not just backlinks?**
  - Investigations are about relationships between wallets, transactions, receipts, and claims, not just Markdown notes. One typed index with evidence tiers and confidence means the graph, operation map, timeline, Inspector, pivots, and agent audits can never disagree.
- **Why not just fork VS Code?**
  - You inherit a massive codebase and permanent merge tax. We need an evidence workstation, not a general-purpose code editor, and the UI pieces we need are about 15 well-maintained libraries.
- **Why React and CSS Modules instead of Solid/Svelte or Tailwind?**
  - The interactive KYLIE replay is React, the dock/tree/graph/chart ecosystem is strongest there, and CSS Modules with tokens-only stylelint turn visual drift into a compile/lint error instead of allowing arbitrary `p-[13px]` values.
- **How do you know it's fast and stays clean as contributors or agents add code?**
  - Performance budgets in 08-guardrails run in CI on a 5k/20k fixture (failing on a 10% regression), alongside boundary lint, ticket-scope checks, and Storybook visual snapshots.
- **Licences and provenance?**
  - The repo is Apache-2.0. Every runtime dependency is MIT, ISC, Apache-2.0, BSD, Unicode-3.0, or the Unlicense, enforced in CI. Every external reference or asset has an intake note and credit in `NOTICE.md`.
