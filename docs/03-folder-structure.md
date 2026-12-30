# 03 · Folder structure

## The ladder

```
tokens → atoms → molecules → organisms → views → chrome → modes
```

| Rung | What it is | Example | Lives in |
|---|---|---|---|
| Tokens | Named values. No components. | `--space-2`, `--row-height` | `packages/tokens` |
| Atoms | One element, one job, plain props | `Button`, `Amount`, `Icon` | `packages/ui/src/atoms` |
| Molecules | A few atoms with one job | `TreeRow`, `TabItem`, `PropertyRow` | `packages/ui/src/molecules` |
| Organisms | A domain-free working part of a pane | `FileTree`, `DataTable`, `CommandPalette` | `packages/ui/src/organisms` |
| Views | Anything that lives in the Workspace as a dockview panel. Movable, hideable, poppable | `CodeViewer`, `GraphView`, `Inspector`, `Explorer` | `packages/viewers`, `packages/viz/src/views`, `packages/shell/src/views` |
| Chrome | The fixed bars plus the Workspace (the one dockview instance) | `TitleBar`, `ActivityBar`, `Workspace`, `StatusBar` | `packages/shell/src/chrome` |
| Modes | Saved layout envelopes | Start, Investigate, Review | `packages/shell/src/modes` |

## The exact tree

Top level:

```
burn-workstation/
├── .github/                       # CI, PR template, issue templates (one per ticket type)
├── .changeset/                    # (M14) release notes
├── apps/                          # web, workshop, desktop
├── packages/                      # config, tokens, themes, icons, ui, case-model,
│                                  # sources, fixtures, viewers, viz, shell, burn-icons (M20)
├── tools/                         # scaffold, lint-fixtures, link-check
├── docs/                          # this handbook, plus docs/intake/ (one note per thing brought in)
├── AGENTS.md                      # = docs/12-agent-rules.md
├── CONTRIBUTING.md                # = docs/13-contributing.md
├── NOTICE.md                      # third-party credits (see 06-icons, 07-themes)
├── LICENSE                        # Apache-2.0
├── README.md
├── biome.json
├── package.json
├── pnpm-workspace.yaml
├── turbo.json
└── tsconfig.base.json
```

`.github/`:

```
.github/
├── workflows/{ci.yml, perf.yml, release.yml}
├── ISSUE_TEMPLATE/{component.md, concern.md, bug.md}
└── pull_request_template.md
```

`apps/`:

```
apps/
├── web/
│   ├── index.html
│   ├── vite.config.ts
│   ├── playwright.config.ts
│   ├── e2e/                       # smoke, frame, viewers, perf/
│   └── src/
│       ├── main.tsx
│       ├── App.tsx                # providers → <Frame/>
│       └── boot/                  # source selection, error boundary, fonts
├── workshop/                      # Storybook 10
│   ├── .storybook/{main.ts, preview.tsx, vitest.setup.ts}
│   ├── vitest.config.ts
│   └── test/theme-coverage.spec.ts
└── desktop/                       # Tauri 2 (M8)
    ├── src/{main.tsx, TauriFolderSource.ts}
    └── src-tauri/{Cargo.toml, tauri.conf.json, capabilities/, src/{main,folder}.rs}
```

The low layers of `packages/`:

```
packages/
├── config/                        # tsconfig.*.json, stylelint.config.mjs, depcruise.cjs
├── tokens/
│   ├── src/{color,type,space,size,radius,motion,z,index}.ts
│   ├── scripts/build.ts           # → dist/tokens.css, dist/tokens.js, dist/tokens.d.ts
│   └── fonts/                     # woff2 + OFL licences
├── themes/
│   └── src/
│       ├── schema.ts, load.ts
│       ├── themes/                # rugburn-dark.json … imported/ (M18)
│       ├── provider/{ThemeProvider.tsx, useTheme.ts}
│       ├── skins/{dockview.css, codemirror.ts, sigma.ts, visx.ts, sonner.css}
│       └── importer/vscode.ts     # M18
└── icons/
    └── src/
        ├── names.ts               # the IconName union (the one list of UI icons)
        ├── registry.ts            # IconName → component, per set
        ├── sets/{lucide.ts, burn.ts}
        └── file-icons/{resolve.ts, seti.ts}   # a path → glyph and colour; the glyphs
```

`packages/ui`, with one component folder shown in full:

```
packages/ui/
└── src/
    ├── atoms/
    │   ├── Button/
    │   │   ├── Button.tsx
    │   │   ├── Button.module.css
    │   │   ├── Button.test.tsx
    │   │   ├── Button.stories.tsx
    │   │   ├── index.ts
    │   │   └── README.md
    │   ├── …                      # one folder per atom in 05-components
    │   └── index.ts               # the atoms barrel
    ├── molecules/<Name>/…         # same six files; molecules/index.ts
    ├── organisms/<Name>/…         # same six files; organisms/index.ts
    ├── hooks/                     # useRovingFocus, useDelayedFlag, …
    └── index.ts                   # re-exports the three layer barrels
```

The case data packages:

```
packages/
├── case-model/
│   └── src/
│       ├── schema/                # case, entity, observation, hypothesis, receipt, note, claim, agent-run (ADR-021)
│       ├── model/                 # ported from rugburn-client
│       ├── import/prepared-case-v2.ts   # ADR-021
│       ├── sources/{CaseSource, FixtureSource}.ts   # interface + in-memory source; write/rename in M11
│       ├── graph/                 # knowledge graph: types, extract/, index(.worker), incremental,
│       │                          # query, unresolved
│       ├── links/                 # wikilink parsing (used by graph/extract)
│       ├── pivots/  queries/  traces/  log/  audit/   # analyst workflows (M11)
│       └── machines/              # folder and draft state machines (pure transitions only)
│   └── bench/                     # index benchmarks
├── sources/                       # @burn/sources: I/O adapters (ADR-022)
│   └── src/{folder/, ApiSource.ts, FolderSource.ts}
└── fixtures/
    ├── scripts/{generate.ts, worst-case.ts}
    ├── sample-case/               # small synthetic case + guide.json for Start mode (M15)
    └── generated/                 # gitignored, CI regenerates
```

The panes and the shell:

```
packages/
├── viewers/
│   └── src/
│       ├── types.ts, registry.ts
│       └── <Viewer>/              # CodeViewer, MarkdownViewer, … (six files each)
├── viz/
│   └── src/
│       ├── projections/{graph.ts, operation.ts, timeline.ts}
│       ├── store/selection.ts
│       ├── layout/                # GraphView's worker, and the forces it shares with a drag
│       ├── parts/<Part>/          # VizAxis, VizTooltip, Scrubber, Camera
│       └── views/<View>/          # GraphView, OperationMap, TimelineView,
│                                  # HeatmapView, SankeyView, WaterfallView
├── shell/
│   └── src/
│       ├── Frame.tsx
│       ├── chrome/<Part>/         # TitleBar, ActivityBar, Workspace, StatusBar
│       ├── views/<View>/          # Explorer, Search, Entities, Inspector, Unresolved,
│       │                          # Runs, SavedQueries, AnalystLog, Guide, Glossary
│       ├── layout/                # default-arrangement, view-state, dnd, hide-show,
│       │                          # maximise, float, popout, envelope, migrations/
│       ├── registries/{commands,views,openers,modes}.ts
│       ├── keybindings/{defaults.json, service.ts}
│       ├── context-keys.ts
│       ├── palette/{Palette.tsx,files.ts,commands.ts}
│       ├── files/useEntries.ts    # the case's files, for the tree, the palette and the search
│       ├── commands/              # one file per command group
│       ├── modes/{start,investigate,review,publish,agent-ops}.json
│       ├── cost/  log/  start/  glossary/  explain/   # M11 and M15 wiring
│       └── empty-states.ts
└── burn-icons/                    # M20: spec/, svg/, scripts/, src/generated/
```

`tools/`:

```
tools/
├── scaffold/                      # pnpm new:component <layer> <Name>
├── lint-fixtures/                 # files that must fail lint (proves the rules work)
├── ticket-scope/                  # each commit vs its own ticket's file list
└── link-check/                    # checks docs links
```

## Files per component

Every atom, molecule, organism, viewer, viz part or view, and shell view gets exactly these six files. `pnpm new:component <layer> <Name>` creates them from templates, so nobody makes them by hand.

| File | Holds | Rules |
|---|---|---|
| `Name.tsx` | The component | Named export `Name`; props type `NameProps` exported; `forwardRef` for anything focusable; `data-testid="name-kebab"` on the root |
| `Name.module.css` | Styles | CSS Modules. Only `var(--token)` values (stylelint enforced). No `!important`. Class names in camelCase |
| `Name.test.tsx` | Unit tests | Vitest + Testing Library. One `describe` per prop group, a11y roles asserted |
| `Name.stories.tsx` | Workshop | One story per state in 05-components, plus `AllStates`. `tags: ['snapshot']` |
| `index.ts` | Public surface | `export { Name } from './Name'; export type { NameProps } from './Name'` and nothing else |
| `README.md` | The spec | Copied from [templates/component-README.md](templates/component-README.md): purpose, props table, states, keyboard, a11y, do and don't |

Optional files, only when needed:
- `Name.types.ts`, once the props type gets long (more than about 30 lines).
- `useName.ts`, for logic worth testing without the DOM.
- `Name.keyboard.test.tsx`, for complex key handling.

## Naming rules

- **Components:** PascalCase nouns (`TreeRow`, not `RenderTreeRow`). The folder name equals the component name.
- **Props:**
  - Booleans are bare adjectives, like the DOM: `disabled`, `selected`, `loading`, `open`.
  - Events are `onX` (`onOpen`, `onSelect`).
  - Render slots are nouns (`toolbar`, `actions`, `decorations`).
- **No synonyms.** Use the words in this table across the whole codebase:

  | Use | Not |
  |---|---|
  | `open` | `launch`, `show` |
  | `select` | `pick`, `choose` |
  | `item` | `entry`, `node` (except in the tree, where a `node` is a file or a folder) |
  | `case` | `investigation`, `project` |
  | `entity` | `object`, `thing` |
  | `receipt` | `proof`, `source` (when we mean the evidence item) |

- **Hooks:** `useX`, one per file.
- **Stores:** `xStore` with selectors `selectX`.
- **Tokens:**
  - CSS variables are `--group-name[-variant]`, like `--surface-2` or `--text-muted`.
  - TS names are camelCase, like `surface2` or `textMuted`.
  - Tokens are named by role, never by colour (`--accent`, not `--blue`).
- **Commands:** `area.verb[.object]`, like `dock.splitRight`, `theme.select` or `case.openFolder`.
- **Test IDs:** the kebab-case of the component (`tree-row`), plus a suffix for parts (`tree-row-twistie`).
- **Files:**
  - Components are PascalCase.
  - Non-component modules are kebab-case (`dock-layout.ts`).
  - JSON data is kebab-case.
- **Branches** are `bw-05-c03-badge`, the ticket ID plus a slug.
- **Commits** follow Conventional Commits with the ticket ID: `feat(ui): BW-06-C01 badge atom`.

## Import boundaries

The ladder and the library fences are enforced in CI by `pnpm lint:boundaries`, which runs dependency-cruiser with `packages/config/depcruise.cjs`, and by Biome `noRestrictedImports` overrides.

| From | May import | May not import |
|---|---|---|
| `tokens` | nothing internal | everything |
| `themes`, `icons` | `tokens` | `ui`, and anything above |
| `ui/atoms` | `tokens`, `icons`, one Radix primitive, and the atoms `Icon`, `VisuallyHidden`, `Spinner`, `Tooltip` | `molecules`, `organisms`, `case-model`, other atoms |
| `ui/molecules` | `tokens`, `icons`, `ui/atoms`, other molecules as long as the molecule graph stays acyclic (`no-circular`) | `organisms`, `case-model` |
| `ui/organisms` | `tokens`, `icons`, `ui/atoms`, `ui/molecules`, the organism's one fenced library | other organisms, `case-model`, dockview (props are our own types; adapters live in `shell/chrome/Workspace`) |
| `case-model` | `zod`, `graphology` only | React, DOM, every internal package (including `sources`) |
| `sources` | `case-model` | `ui`, `viewers`, `viz`, `shell`, React |
| `viewers`, `viz` | everything below, plus `case-model` | each other (viz parts and views talk only through the store), `shell` |
| `shell/views`, `shell/chrome`, `shell/layout` | everything below | one view importing another view (they share stores, not imports) |
| `shell/modes` | nothing (JSON) | – |
| `apps/*` | package barrels only (`@burn/ui`, never `@burn/ui/src/atoms/Button/Button`) | deep imports |

Some general rules on top of that table:
- **Package manifests.** Every package under `packages/` has `package.json` (name `@burn/<dir>`, `"private": true`, `"type": "module"`, `"exports": { ".": "./src/index.ts" }`; packages ship TypeScript source and Vite compiles it, so there's no per-package build step except `tokens`), `tsconfig.json` (extends the shared library config from `packages/config`, sets only `include`) and `src/index.ts`. The first ticket that touches a package creates all three: `tokens` BW-02-02, `ui` BW-02-06 (with the three layer barrels), `themes` BW-02-07, `shell` BW-02-08, `case-model` BW-04-01, `sources` BW-04-08. Later tickets edit `package.json` only to add a dependency their ADR covers.
- **Barrels only across packages.** Inside a package, import from the layer barrel (`../atoms`), not from a sibling's internals.
- **No cycles anywhere.** dependency-cruiser's `no-circular` rule enforces this.
- **Proof the rules work.** `tools/lint-fixtures/` contains one file per rule that must fail. CI runs lint on it and expects every one of them to fail, so a silently broken rule gets caught.

Here's a sample of the dependency-cruiser config. The full file lands in BW-02-03.

```js
// packages/config/depcruise.cjs (excerpt)
forbidden: [
  { name: 'atoms-no-molecules', from: { path: 'packages/ui/src/atoms' },
    to: { path: 'packages/ui/src/(molecules|organisms)' } },
  // molecules may compose other molecules; the 'no-circular' rule below keeps that graph acyclic
  { name: 'molecules-no-up', from: { path: 'packages/ui/src/molecules' },
    to: { path: 'packages/(ui/src/organisms|case-model)' } },
  { name: 'ui-domain-free', from: { path: 'packages/ui' }, to: { path: 'packages/case-model' } },
  { name: 'case-model-pure', from: { path: 'packages/case-model' },
    to: { path: '(node_modules/(react|react-dom)|packages/(?!case-model))' } },
  { name: 'shell-views-isolated', from: { path: 'packages/shell/src/views/([^/]+)/' },
    to: { path: 'packages/shell/src/views/(?!$1)[^/]+/' } },
  { name: 'viz-views-isolated', from: { path: 'packages/viz/src/views/([^/]+)/' },
    to: { path: 'packages/viz/src/views/(?!$1)[^/]+/' } },
  { name: 'no-circular', from: {}, to: { circular: true } },
]
```
