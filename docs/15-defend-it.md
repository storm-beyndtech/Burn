# 15 · Defend it

## The pitch (30 seconds)

"I built the Burn Workstation, an IDE-style app for on-chain investigations. It's a React and TypeScript monorepo with a strict layer ladder from tokens to atoms, molecules, organisms, views, chrome and modes, and lint enforces every import boundary. The workspace is one fluid layout tree: every view can be dragged, split, hidden, maximised or popped out, and it's saved per case and per mode with migrations. At the core is a typed knowledge graph of notes, wallets, transactions, observations and claims, with confidence and evidence tiers on every edge. The Obsidian-style graph, the operation map, backlinks and one-click pivots are all views of that one index. It has a token-driven theme system that can import VS Code themes and skins every third-party library. Every view shares one selection, so brushing a timeline filters the graph, the map, the Sankey and the heatmap together. Analysts get repeatable traces, a credit cost meter and an append-only log, and novices get a guided Start mode on a synthetic sample case. It's tested on seeded fixtures shaped like real cases, has perf budgets in CI, ships to the web on every PR and to the desktop as signed Tauri builds. The work is split into 238 small tickets that any agent or contributor can pick up without learning the whole system."

## The longer story (2 minutes, in order)

1. **Problem.** Investigators juggle wallets, receipts, notes and agent output across tools. They need an IDE for evidence.
2. **First attempt.** I forked OpenCode, and it drifted because the framework and the product shape didn't match. I measured why (01-vision) and chose to build from scratch, keeping our data models and renderer ideas.
3. **Architecture.** Layers, registries, a framework-free case model behind `CaseSource`, and a knowledge-graph index everything reads. A fluid layout where every view goes anywhere. Same UI for fixtures, folders, desktop and API.
4. **Design system.** Tokens first, an inventory of 118 components with their states, a Storybook workshop with visual regression, and skins for dockview, CodeMirror, sigma and visx.
5. **Quality gates.** Boundary lint, tokens-only CSS, theme coverage and contrast tests, perf budgets, a ticket-scope check, and a Definition of Done.
6. **Delivery.** Vercel previews per PR, a signed Tauri release pipeline, SBOMs, a licence check.
7. **Working with agents.** I wrote the handbook so that coding agents get a fence and a ticket instead of a vibe. That's what made the work parallel and reviewable.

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
| [050](adr/ADR-050-patterns-in-transfers.md) | Six rules read patterns off a case's EVM transfers, mixer deposits among them, and the Inspector shows them as derived claims that cite every transaction |
| [051](adr/ADR-051-links-across-lookalikes-bridges-and-mixers.md) | Transfers with a near-copy of a real address are set aside before any rule reads them; the two sides of a bridge are joined by its own record, and the two sides of a mixer by a wallet on both |
| [053](adr/ADR-053-windows-of-a-chain.md) | Every transfer between two moments: each slot is read, proved empty by the next block, or a gap |
| [054](adr/ADR-054-links-from-other-programs.md) | Links that another program found in a window come in as proposals, once the chain states each payment again |
| [055](adr/ADR-055-licences-under-tauri.md) | Zlib joins the allowed licences, and five named MPL-2.0 crates for the desktop app only (Tauri needs them) |
| [056](adr/ADR-056-code-reads-as-code.md) | Python, JavaScript, SQL, shell and the rest are coloured by CodeMirror's own parsers, in files and in notes (adds to 004 and 048) |
| [057](adr/ADR-057-editing-a-case.md) | Notes and text files are edited where they are read and save by themselves; evidence never can be, and nobody's change is written over |
| [058](adr/ADR-058-reading-the-chain-in-the-app.md) | The desktop app reads a wallet into a case with the code of `burn fetch`, and the RPC URL is kept in Windows' password store, never in a case or on the page |

## Questions you'll get, and short answers

- **Why not just fork VS Code?**
  - You inherit a huge codebase and a merge tax forever. Void showed the cost: it was archived in June 2026.
  - We need an evidence workstation, not a code editor, and the parts we need are about 15 well-known libraries.
- **Why React and not Solid or Svelte?**
  - Our existing preview is React.
  - The dock, tree, palette and chart ecosystems are strongest there.
  - It's the biggest contributor pool.
- **Why CSS Modules instead of Tailwind?**
  - Tailwind's arbitrary values (`p-[13px]`) are exactly how agents drift.
  - CSS Modules with tokens-only stylelint make drift a lint error.
- **How do you stop agents making a mess?**
  - Tickets with file lists, a CI check that enforces them, boundary lint, an inventory they can't extend without a PR, and visual snapshots.
- **What's the difference between your panels and a drawer?**
  - A drawer slides over content and has to be opened and closed.
  - Our views live in one layout tree. They take real space, resize against their neighbours, can go anywhere, and keep their state when hidden. A CI check bans drawers.
- **Why a knowledge graph and not just backlinks?**
  - Investigations are about relationships between wallets, transactions and evidence, not just notes.
  - One typed index with tiers and confidence means the graph, the map, pivots and audits can never disagree.
- **How do you know it's fast?**
  - Budgets in 08-guardrails, measured in CI on a 5k/20k fixture, failing on a 10% regression.
- **Licences?**
  - The repo is Apache-2.0. Everything runtime is MIT, ISC, Apache-2.0, BSD, Unicode-3.0, Zlib or the Unlicense, checked in CI. The desktop app also carries five unchanged MPL-2.0 crates under Tauri (ADR-055).
  - Every file brought in from the fork or rugburn-client has an intake note recording where it came from and under which licence.
  - Copyleft projects are references only, and every bundled asset is credited in NOTICE.md.
