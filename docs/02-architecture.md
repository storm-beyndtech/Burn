# 02 · Architecture

## The short version

The app is a React 19 + TypeScript single-page app built with Vite, in a pnpm + Turborepo monorepo. Packages are stacked in layers, and a package may only import from layers below it. Two ideas carry the whole design:

- **Fluid layout.** The window is three fixed bars around one dockview layout tree. Every view (Explorer, Inspector, Graph, Map, a file) is a panel in that tree, so the user can arrange it however they like.
- **Knowledge graph from day one.** The case is indexed into a typed knowledge graph in `case-model` from M4, and every view (Graph View, the operation map, backlinks, pivots) is a projection of that one index.

The shell owns the chrome and the registries, and features plug in through them. Case data comes through a `CaseSource` interface, so the same UI works on fixtures, a local folder, the desktop app or the Rugburn API.

## Layers

```
L8  apps/web · apps/desktop · apps/workshop
L7  shell/modes            (layout presets, data only)
L6  shell/chrome + shell/views + shell/registries + shell/layout
L5  viewers · viz · sources  (sources: I/O adapters over case-model, no UI)
L4  ui/organisms
L3  ui/molecules
L2  ui/atoms
L1  icons · themes
L0  tokens          case-model incl. the knowledge-graph index (no React, no DOM; importable from L5 and up)
```

Rules, enforced by dependency-cruiser (see [03-folder-structure](03-folder-structure.md#import-boundaries)):

- **Downward only.** Imports go down the stack, never up or sideways, with the few exceptions listed in 03.
- **ui stays domain-free.** `ui` never imports `case-model`. Viewers, viz and shell turn case data into plain props.
- **case-model is plain TypeScript.** It imports nothing internal and no React or DOM, so it runs in tests, workers, Node scripts and Tauri. State machines in it are pure (inputs in, next state and effects out). Anything that does browser or network I/O lives in `packages/sources` (ADR-022).

## Packages

| Package | Name | Owns |
|---|---|---|
| `packages/config` | `@burn/config` | Shared tsconfig, stylelint, dependency-cruiser configs |
| `packages/tokens` | `@burn/tokens` | Token source in TypeScript, plus generated `tokens.css` and `tokens.js` |
| `packages/themes` | `@burn/themes` | Theme schema, built-in themes, ThemeProvider, third-party skins, VS Code importer |
| `packages/icons` | `@burn/icons` | Icon names, registry, Lucide set, the file icons from Seti, the Burn set later |
| `packages/ui` | `@burn/ui` | Atoms, molecules, organisms |
| `packages/case-model` | `@burn/case-model` | Schemas, the prepared-case v2 import (ADR-021), models, the `CaseSource` interface and FixtureSource, the knowledge-graph index (extractors, indexer, query API), pivots, queries, traces, analyst log, audits, pure state machines |
| `packages/sources` | `@burn/sources` | I/O adapters: the browser folder adapter (M4), ApiSource (M11), FolderSource (M16). Imports case-model; never imported by it (ADR-022) |
| `packages/fixtures` | `@burn/fixtures` | Seeded generators for real-shape and worst-case fixtures |
| `packages/viewers` | `@burn/viewers` | One viewer per file type, and the viewer registry |
| `packages/viz` | `@burn/viz` | Projections over the index, the selection store, chart parts, GraphView and the five chart views |
| `packages/shell` | `@burn/shell` | Chrome, the Workspace (dockview), layout engine, shell views, registries, modes, keybindings, state |
| `packages/burn-icons` | `@burn/burn-icons` | Optional, M20: our own icon set and its generator |
| `apps/web` | `@burn/web` | Boot: providers, source selection, mounting the shell |
| `apps/workshop` | `@burn/workshop` | Storybook: the component workshop and visual tests |
| `apps/desktop` | `@burn/desktop` | Tauri 2 wrapper and native adapters |

### Rust crates (ADR-025, ADR-026)

A Cargo workspace sits beside the pnpm workspace. It's outside the TypeScript layer ladder and joins it in two places only: the case-folder JSON Schema, which Rust (serde) and `case-model` (zod) are both tested against, and Tauri commands in `apps/desktop`.

| Crate | Owns |
|---|---|
| `crates/burn-core` | Receipts, canonical hashing, the `ChainAdapter` trait, the case-folder writer, verification |
| `crates/burn-chain-solana` | Solana adapter over JSON-RPC |
| `crates/burn-chain-evm` | EVM adapter (second chain: Base first, ADR-028) |
| `crates/burn-cli` | The `burn` binary: `fetch`, `verify`, `case` |
| `crates/burn-mcp` | The agent harness: Burn's core as an MCP server |

## Registries (how things plug in)

The shell owns five registries. Contributors add entries; they never edit the shell to add a feature.

| Registry | Entry shape | Read by |
|---|---|---|
| commands | `{ id, title, category, icon?, when?, run }` | Palette, menus, keybindings, toolbars |
| keybindings | `{ key, command, when? }` (JSON defaults) | Keybinding service |
| views | `{ id, title, icon, component, defaultPlacement, singleton, renderer, stateKey }` | ActivityBar, Workspace, layout commands |
| openers | `{ canOpen(item), viewerId }` | Dock (opening a tab) |
| modes | `{ id, title, envelope }` (a layout envelope, see below) | TitleBar mode switch |

Viewers have their own registry in `@burn/viewers` with `{ id, canOpen, component, title, icon }`. The openers registry points at it.

## Data flow

```
CaseSource (Fixture | Folder | Tauri | Api)
   │  list / read / watch  (+ write / rename from M11)
   ▼
case-model: parse + validate (zod)
   ▼
knowledge-graph index (worker) ◄── incremental updates from watch()
   │  query API: neighbours, path, byKind, search, backlinks, subscribe
   ├─► projections (viz): graph, operation, timeline
   ├─► pivots, saved queries, traces, audits
   └─► backlinks, unresolved links, claims
                 │
                 ▼
     selection store (zustand): selectedIds (node ids), hoveredId, timeWindow
       ▲         ▲          ▲            ▲          ▲
    Explorer  viewers   GraphView   OperationMap  Inspector   (and popout windows)
```

- **One selection, shared.** Any view can write a selection, and every view and the Inspector read it, including views in popout windows (synced over `BroadcastChannel`). Views never talk to each other directly.
- **Derived data is cached** per case and per index revision.
- **Heavy work runs in workers:** the index build, graph layout, and parsing files above 5MB.

## The knowledge graph

The index lives in `packages/case-model/src/graph` and is the brain of the app. It's built in M4, before any UI needs it, and its views (Graph View, the operation map and the timeline) are the first real views, at M6. Obsidian builds its graph from links between notes. Ours does the same, plus on-chain entities and evidence. The decision is in [ADR-019](adr/ADR-019-knowledge-graph.md).

**Nodes**

| Kind | From |
|---|---|
| `note` | Markdown files |
| `wallet`, `token`, `tx`, `program` | Entities in case files and transfers |
| `observation`, `hypothesis` | Observation and hypothesis records |
| `receipt` | Receipt files and tx signatures cited as receipts |
| `claim` | Claim blocks in notes |
| `unresolved` | Placeholder for a link target that doesn't exist yet |

**Edges** (every edge carries `confidence` 0–1, `tier` observed/derived/hypothesis, `firstSeen`, `lastSeen` and `source` with the file and position it came from)

| Kind | Meaning |
|---|---|
| `wikilink` | A note links to anything with `[[ID]]` |
| `funds` | Value moved from one wallet to another (amount as an integer in the chain's base unit, lamports on Solana and wei on EVM chains, with the chain, the asset and its decimals; tx ref) |
| `pays-fee-for` | A wallet paid a transaction's fee (wallet to transaction; not a transfer, not a link between wallets) |
| `signs` | A wallet signed a transaction (wallet to transaction) |
| `cosigns` | A table's `cosign` row: one wallet co-signed with another, as the row states it |
| `launches` | A wallet created a token, as a launch list states it (ADR-045); the edge says when the list couldn't tell the creator from the fee payer |
| `cites` | A claim or note cites a receipt |
| `supports` / `contradicts` | Evidence for or against a claim or hypothesis |
| `derived-from` | A derived observation and the observations it came from |

**How it stays current**

1. **Extractors** are pure functions per file type that return nodes and edges.
2. **Full build** runs in a worker on open.
3. **Incremental updates** come from `CaseSource.watch()`. Only the changed file is re-extracted, and its old nodes and edges are diffed out.
4. **A property test** checks that a full rebuild and any sequence of incremental edits give the same graph.

**Query API**
- `neighbours(id, { depth, kinds, tiers, minConfidence, timeWindow })`
- `path(a, b)`
- `byKind(kind)`
- `search(text)`
- `backlinks(id)`
- `unresolved()`
- `subscribe(query, cb)`, which fires once per relevant change

**One brain for agents and analysts.** The same query API serves the views, the workflows and the agent harness. Funding backtrace, clusters and timeline reconstruction (M11) are written once against it; an analyst runs them as pivots, and an agent runs them as harness tools (ADR-026). Whatever either one adds lands back in the index as derived or hypothesis records with receipts, so the graph an analyst looks at is the graph an agent reasoned over. Nothing keeps a second index or a private cache of relationships.

**Positions are not part of the graph.** Layout coordinates belong to each view's state (09-visualization), never to the index or the case files, so no query can confuse "drawn nearby" with "related".

**Unresolved links** become placeholder nodes that keep their edges and sources. They resolve automatically when the target appears, and the Unresolved view lists them.

**Budgets** are in [08-guardrails](08-guardrails.md#performance-budgets).

## Fluid layout

The decision is in [ADR-018](adr/ADR-018-fluid-layout.md).

**The structure**

```
┌ TitleBar (fixed) ─────────────────────────────────────────────┐
├ ActivityBar ┬ Workspace: ONE dockview layout tree ────────────┤
│ (fixed rail │   groups (tabs) split horizontally/vertically,  │
│  of views)  │   edge groups, floating groups, popout windows  │
├─────────────┴─────────────────────────────────────────────────┤
└ StatusBar (fixed) ────────────────────────────────────────────┘
```

**Panels, not drawers.** A drawer or slide-over sits on top of the layout and has to be opened and closed. A view in a layout tree takes real space, can be resized against its neighbours, and stays where you put it.

**Everything is a view.** Explorer, Search, Entities, Inspector, Graph, Map, Timeline, Runs and every open file are views. Any view can be:

| Action | How | dockview API |
|---|---|---|
| dragged into any group or onto an edge | drag its tab, or its item in the ActivityBar | built-in drag and drop |
| split right or down | drag to an edge, or `group.splitRight` / `group.splitDown` | `moveTo` with a position |
| stacked as tabs | drop on a tab strip | built-in |
| put away in the activity bar | close its tab, click its item, or `view.hide.<id>`. It leaves the tree, and its last placement is remembered. The last view of a group hides the group instead, which keeps its place and size | `removePanel` plus our hidden list, or `setVisible` |
| shown again | click it in the ActivityBar, or `view.show.<id>` | `addPanel` at the remembered position |
| made to fill the window | `group.maximise` (Esc restores) | `maximizeGroup` / `exitMaximizedGroup` |
| floated, and put back | `group.float` | `addFloatingGroup`, `moveTo` |
| popped out | `group.popout` (a browser window now, a Tauri window in M8) | `addPopoutGroup` |
| edge groups shown or hidden | Ctrl+B / Ctrl+Alt+B | `addEdgeGroup`, `setVisible` |
| undone | `layout.undo` / `layout.redo` | ours: the last 20 layouts, as `toJSON()` gives them. The history of dockview is in its paid package |

**The default arrangement** puts files and charts in the centre and the Inspector in a right edge group. The right side is there only while something is selected, as one pane without a tab strip; with nothing selected the views have all the room. The Explorer is the left edge group, which its item in the ActivityBar or Ctrl+B hides; Search and Entities share its place and wait in the bar until they are asked for (BW-07-34, BW-09-12); a view that isn't built has no slot, so no placeholder is ever on screen (BW-09-09). Runs sits beside the waterfall in the agents tab. It's just the first JSON a case gets, and nothing in the code assumes a view lives in a particular place.

**Hidden views keep their state.**
- Each view stores its UI state (scroll, expanded rows, filters, camera) in the view-state store under its `stateKey`, so unmounting loses nothing.
- Heavy views (Graph, Map) use `renderer: 'always'` so background tabs don't rebuild.

**Persistence**

The saved layout is an envelope:

```json
{ "schema": 1, "dockview": { "…": "api.toJSON()" }, "hidden": [{ "view": "graph", "…": "its group, and its place among the tabs" }],
  "lifted": { "timeline": { "…": "where a floating view goes back to" } } }
```

- One envelope is saved per case, in localStorage. It is a few kilobytes, and it is read before the first frame, so a case never opens one way and then jumps to another. A layout per mode comes with modes (M13).
- `migrations/vN.ts` upgrades old envelopes one version at a time, with tests on stored samples.
- An envelope that can't be read, or that a newer Burn wrote, is left out, and the case opens in the default arrangement.
- On a phone nothing is saved: the one group it shows isn't an arrangement.

**Every layout action is a command**, so it shows up in the palette, and it either has a keybinding or a written reason for not having one. The palette parity test enforces this.

**Not allowed:**
- Drawers, sheets and slide-overs, for anything.
- Modal panels for anything a view can do.

The only overlays are the palette, menus, popovers, tooltips, toasts and confirmation dialogs. Two fences of the boundary check enforce this in CI (BW-07-19).

## State

| State | Where | Persisted |
|---|---|---|
| Layout envelope per case (and per mode from M13) | `shell/layout/envelope.ts` | localStorage, versioned with migrations |
| View UI state (scroll, filters, camera) | `shell/layout/view-state.ts` | Inside the envelope |
| Mode presets | `shell/modes/*.json` | Shipped with the app |
| Theme and file-icon theme | `themes` provider, `icons` setting | localStorage |
| Selection, time window | `viz/store/selection.ts` | Session only |
| Case data and the knowledge-graph index | `case-model` | Not persisted. The index is rebuilt from sources (they're the truth) |
| Saved queries, traces, analyst log | Case folder (`queries/`, `traces/`, `analyst-log.jsonl`) | Yes, as files in the case, so they diff in git |

## Third-party libraries and where they're allowed

Each library is fenced to one place by lint, so swapping one later touches one package.

| Library | License | Allowed in |
|---|---|---|
| react, react-dom | MIT | everywhere above L0 |
| @radix-ui/* | MIT | `packages/ui` only |
| lucide-react | ISC | `packages/icons/src/sets/lucide.ts` only |
| dockview-react (not dockview-enterprise) | MIT | `shell/chrome/Workspace`, `shell/layout`, `themes/skins/dockview.css` |
| react-arborist | MIT | Not installed. The tree is our own code (ADR-047) |
| @tanstack/react-table, @tanstack/react-virtual | MIT | Not installed. The table is our own code (ADR-049) |
| cmdk | MIT | `ui/organisms/CommandPalette` |
| sonner | MIT | `ui/molecules/Toast` |
| @codemirror/*, @lezer/* | MIT | `packages/viewers`, `themes/skins/codemirror.ts`. The languages are listed in ADR-056 |
| shiki | MIT | Not installed. Code takes the CodeMirror skin (ADR-048) |
| unified, remark-*, rehype-* | MIT | Not installed. `@lezer/markdown` reads notes (ADR-048) |
| sigma | MIT | `packages/viz` |
| graphology | MIT | `case-model/src/graph` (index), `packages/viz` |
| @visx/*, d3-* | MIT / ISC | `packages/viz` |
| zustand | MIT | `viz/store`, `shell/state` |
| zod | MIT | `case-model`, `themes/schema.ts`, `shell/layout/envelope.ts` |
| fuzzysort | MIT | `shell/palette` |
| @tauri-apps/*, and in Rust tauri, tauri-plugin-dialog and serde | MIT / Apache-2.0 | `apps/desktop` only, which also uses the crates of the core (ADR-058) |
| keyring-core, windows-native-keyring-store | MIT / Apache-2.0 | `apps/desktop` on Windows only: remembers the RPC URL (ADR-058) |
| xterm.js | MIT | `viewers/Terminal` (M19) |
