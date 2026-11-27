# 05 · Component inventory

Every component in the workstation, by layer. If it's not on this list, it doesn't exist yet, and adding one starts with a PR to this file (see 12-agent-rules).

Everything that shows inside the Workspace (shell views, viewers and viz views) is a **view**: a dockview panel the user can drag, split, stack, hide, maximise or pop out. There are no fixed slots; see 08-guardrails.

States use the eight standard names: `default`, `hover`, `focus`, `active`, `disabled`, `loading`, `empty`, `error`. Each listed state gets its own story, and the `AllStates` story renders them side by side for the visual snapshot. **This inventory wins:** a state that isn't listed doesn't apply, so don't invent it. The four interactive states in 08-guardrails (hover, focus, active, disabled) apply only to the interactive atoms (Button, IconButton, Link, Slider, Checkbox, Switch), and their rows list all four; the generator fails if one is missing.

No component depends on a component from a later milestone; the generator fails if one does. Chrome rows are the exception: their "Uses" column is the final composition, and each piece is wired in by the concern ticket in that piece's milestone (for example TitleBar content in M7, the mode switch in M18).

"M" is the milestone where the component is first needed and built. "Ticket" links into the task catalog.

| Layer | Count | Lives in |
|---|---|---|
| Atoms | 30 | `packages/ui/src/atoms` |
| Molecules | 40 | `packages/ui/src/molecules` |
| Organisms | 11 | `packages/ui/src/organisms` |
| Viewers | 8 | `packages/viewers/src` |
| Viz parts and views | 9 | `packages/viz/src/{parts,views}` |
| Shell views | 10 | `packages/shell/src/views` |
| Chrome | 4 | `packages/shell/src/chrome` |
| Modes | 5 | `packages/shell/src/modes` |
| **Total** | **117** | |

## Atoms

The smallest pieces. They import only tokens, icons and one Radix primitive at most. Allowed atom-to-atom imports: `Icon`, `VisuallyHidden`, `Spinner`, `Tooltip`. Atoms take plain props and never know about cases.

| Name | M | Purpose | Props | States | Uses | Ticket |
|---|---|---|---|---|---|---|
| **Surface** | 2 | A box at one of four elevation levels (`--surface-0` to `--surface-3`; level 3 also gets `--shadow-popover`). It's the only way to set a background and border. | `level: 0|1|2|3`, `bordered?: boolean`, `as?: ElementType`, `children` | default | – | BW-02-C01 |
| **Text** | 2 | Text on the type scale, with no free font sizes. | `size: 'xs'|'sm'|'md'|'lg'|'h2'|'h1'`, `weight?: 'regular'|'semibold'`, `tone?: 'default'|'muted'|'faint'|'accent'|'danger'|'success'`, `truncate?: boolean`, `as?` | default · disabled | – | BW-02-C02 |
| **Mono** | 2 | Monospace text with tabular digits, for code-like values. | `size: 'xs'|'sm'|'md'`, `tone?`, `children` | default · disabled | – | BW-02-C03 |
| **Separator** | 2 | A `--border-width` rule in `--border` between groups of items. | `orientation: 'horizontal'|'vertical'`, `inset?: 0|1|2` | default | – | BW-02-C04 |
| **ScrollArea** | 2 | A scroll container with `--scrollbar-size` scrollbars in `--scrollbar-thumb` / `--scrollbar-thumb-hover` on a transparent track (Radix ScrollArea). | `axis?: 'y'|'x'|'both'`, `children` | default · hover | – | BW-02-C05 |
| **VisuallyHidden** | 2 | Content for screen readers only. | `children` | default | – | BW-02-C06 |
| **Swatch** | 3 | A colour sample for the theme picker and legends. | `token: ColorToken`, `size?: 'sm'|'md'`, `shape?: 'square'|'circle'|'line'` | default | – | BW-03-C01 |
| **Tooltip** | 3 | A Radix tooltip: `--tooltip-delay` (500ms) first delay, then instant for `--tooltip-skip` (800ms) while moving between triggers. | `content: ReactNode`, `side?`, `kbd?: string[]`, `children` | default · focus | – | BW-03-C02 |
| **Icon** | 3 | Renders a UI icon by name from the icon registry. This is the only way to draw a UI icon. | `name: IconName`, `size?: 'sm'|'md'|'lg'` (14/16/20), `tone?`, `label?: string` (omitted means aria-hidden) | default · disabled | BW-03-09 | BW-03-C03 |
| **FileIcon** | 5 | Renders the file or folder icon from the active file-icon theme. | `path: string`, `kind: 'file'|'folder'`, `open?: boolean`, `size?: 'sm'|'md'` | default · disabled | BW-05-01, BW-05-02 | BW-05-C01 |
| **Badge** | 5 | A small count or label. | `tone?: 'neutral'|'accent'|'danger'|'warning'|'success'`, `children` | default | – | BW-05-C02 |
| **StatusDot** | 5 | A `--dot-size` (6px) state dot. No animation. | `tone`, `pulse?: boolean`, `label: string` | default · loading | – | BW-05-C03 |
| **Spinner** | 5 | A `--spinner-sm` or `--spinner-md` (12 or 16px) activity indicator. Reduced motion shows a static ring. | `size?: 'sm'|'md'`, `label?: string` | loading | – | BW-05-C04 |
| **Skeleton** | 5 | A placeholder block while loading. | `width?: string`, `height?: SizeToken`, `lines?: number` | loading | – | BW-05-C05 |
| **Button** | 5 | A text button. | `variant: 'primary'|'secondary'|'ghost'|'danger'`, `size?: 'sm'|'md'`, `iconStart?: IconName`, `iconEnd?: IconName`, `loading?`, `disabled?`, `onClick` | default · hover · focus · active · disabled · loading | – | BW-05-C06 |
| **IconButton** | 5 | A square icon-only button. `label` is required and drives the tooltip and aria-label. | `icon: IconName`, `label: string`, `kbd?: string[]`, `size?: 'sm'|'md'`, `pressed?: boolean`, `loading?`, `disabled?` | default · hover · focus · active · disabled · loading | – | BW-05-C07 |
| **Kbd** | 5 | A keyboard shortcut chip that renders the right glyphs per OS. | `keys: string[]` | default | – | BW-05-C08 |
| **TextInput** | 6 | A single-line input. | `value`, `onChange`, `placeholder?`, `size?: 'sm'|'md'`, `iconStart?`, `invalid?`, `disabled?` | default · hover · focus · disabled · error | – | BW-06-C01 |
| **MiddleTruncate** | 8 | Middle ellipsis (`GeUn…a1F3`), with the full value kept for copy and the tooltip. | `value: string`, `head?: number` (4), `tail?: number` (4) | default | – | BW-08-C01 |
| **Address** | 8 | An on-chain address or signature: Mono plus MiddleTruncate. Display only. | `value: string`, `kind?: 'wallet'|'token'|'program'|'tx'`, `head?`, `tail?` | default · hover · empty | – | BW-08-C02 |
| **Amount** | 8 | A number with its unit: fixed decimals per unit, tabular digits, sign tone. Takes bigint lamports. | `value: bigint|string|number`, `unit: 'SOL'|'lamports'|'USD'|'token'|'credits'`, `decimals?`, `signed?` | default · empty | – | BW-08-C03 |
| **Timestamp** | 8 | A time value in absolute, relative or clock form, with the zone label shown. | `value: string|number`, `format?: 'abs'|'rel'|'clock'`, `tz?: 'WAT'|'UTC'` | default · empty | – | BW-08-C04 |
| **Link** | 8 | An internal or external link. External links get an icon and open in a new tab. | `href`, `external?: boolean`, `children` | default · hover · focus · active · disabled | – | BW-08-C05 |
| **EvidenceTag** | 9 | Marks a claim as observed, derived or hypothesis. Colour plus a letter, so it's never colour-only. | `kind: 'observed'|'derived'|'hypothesis'`, `compact?: boolean` | default | – | BW-09-C01 |
| **Confidence** | 9 | Confidence 0–1 shown as a two-digit number plus a 4-step bar. Never colour alone. | `value: number`, `size?: 'sm'|'md'` | default · empty | – | BW-09-C02 |
| **Slider** | 11 | Radix slider, single or range, for confidence and time filters. Shows values in Mono. | `value: number|[number,number]`, `min`, `max`, `step`, `onChange`, `label`, `format?` | default · hover · focus · active · disabled | – | BW-11-C01 |
| **ProgressBar** | 16 | Determinate or indeterminate progress. | `value?: number` (0–1, omitted means indeterminate), `label` | default · loading | – | BW-16-C01 |
| **GlossaryTerm** | 19 | Dotted-underline term with a one-line tooltip definition; click opens it in the Glossary view. | `termId`, `children` | default · hover · focus | – | BW-19-C01 |
| **Checkbox** | 20 | A Radix checkbox. | `checked: boolean|'indeterminate'`, `onCheckedChange`, `disabled?`, `label` | default · hover · focus · active · disabled | – | BW-20-C01 |
| **Switch** | 20 | A Radix switch for settings. | `checked`, `onCheckedChange`, `disabled?`, `label` | default · hover · focus · active · disabled | – | BW-20-C02 |

## Molecules

A few atoms with one job. They import atoms and may compose other molecules (for example Breadcrumbs uses Menu), as long as the molecule import graph stays acyclic; dependency-cruiser's `no-circular` rule enforces that. `Menu` and `Toolbar` export a small family from one folder.

| Name | M | Purpose | Props | States | Uses | Ticket |
|---|---|---|---|---|---|---|
| **StatusBarItem** | 3 | Icon plus text in the status bar, optionally clickable, with a tooltip. | `icon?`, `children`, `tooltip?`, `onClick?` | default · hover · focus · active | Icon (BW-03-C03), Text (BW-02-C02), Tooltip (BW-03-C02) | BW-03-C04 |
| **ThemeOption** | 3 | A row in the theme picker: swatch strip, name and polarity. | `themeId`, `name`, `polarity: 'dark'|'light'`, `swatches: ColorToken[]`, `selected?` | default · hover · focus · active | Swatch (BW-03-C01), Text (BW-02-C02) | BW-03-C05 |
| **TreeRow** | 5 | One row of the tree: indent, twistie, FileIcon, label and trailing decorations. | `depth`, `label`, `path`, `kind`, `expanded?`, `selected?`, `focused?`, `decorations?: ReactNode`, `childrenState?: 'idle'|'loading'|'error'` | default · hover · focus · active · disabled · loading · empty · error | FileIcon (BW-05-C01), Icon (BW-03-C03), Text (BW-02-C02), Badge (BW-05-C02), Spinner (BW-05-C04) | BW-05-C09 |
| **ListRow** | 5 | A generic row: icon, primary and secondary text, trailing meta. | `icon?`, `primary`, `secondary?`, `meta?`, `selected?` | default · hover · focus · active · disabled | Icon (BW-03-C03), Text (BW-02-C02) | BW-05-C10 |
| **SectionHeader** | 5 | A collapsible header for sidebar and inspector sections, with an action slot. | `title`, `collapsed?`, `onToggle`, `actions?: ReactNode`, `count?: number` | default · hover · focus · active | Icon (BW-03-C03), Text (BW-02-C02), Badge (BW-05-C02) | BW-05-C11 |
| **EmptyState** | 5 | Icon, one-line title, body and an optional action. Used by every pane. | `icon`, `title`, `body?`, `action?: {label, onClick}` | empty | Icon (BW-03-C03), Text (BW-02-C02), Button (BW-05-C06) | BW-05-C12 |
| **ErrorState** | 5 | Icon, title, copyable error detail and a retry action. | `title`, `detail?: string`, `onRetry?` | error | Icon (BW-03-C03), Text (BW-02-C02), Button (BW-05-C06), Mono (BW-02-C03) | BW-05-C13 |
| **LoadingState** | 5 | Skeleton rows. Shows a label only after 300ms, to avoid flashing. | `rows?: number`, `label?` | loading | Skeleton (BW-05-C05), Text (BW-02-C02) | BW-05-C14 |
| **Menu** | 5 | Radix dropdown and context menus. Exports Menu, ContextMenu, MenuItem, MenuCheckboxItem, MenuSeparator and MenuSub. | `items` or children, with MenuItem taking `icon?`, `label`, `kbd?`, `disabled?`, `danger?` | default · hover · focus · disabled | Icon (BW-03-C03), Text (BW-02-C02), Kbd (BW-05-C08), Separator (BW-02-C04) | BW-05-C15 |
| **ActivityBarItem** | 5 | One view in the ActivityBar: icon, badge, active marker, hidden dot; draggable onto the Workspace. | `viewId`, `icon`, `label`, `active?`, `hidden?`, `badge?` | default · hover · focus · active | IconButton (BW-05-C07), Badge (BW-05-C02), StatusDot (BW-05-C03) | BW-05-C16 |
| **SearchField** | 6 | TextInput plus a search icon, clear button and a Kbd hint. | `value`, `onChange`, `placeholder`, `kbd?`, `loading?` | default · hover · focus · loading · empty · error | TextInput (BW-06-C01), Icon (BW-03-C03), IconButton (BW-05-C07), Kbd (BW-05-C08), Spinner (BW-05-C04) | BW-06-C02 |
| **CommandItem** | 6 | A cmdk row: icon, title, category and keybinding. | `icon?`, `title`, `category?`, `kbd?`, `disabled?` | default · active · disabled | Icon (BW-03-C03), Text (BW-02-C02), Kbd (BW-05-C08) | BW-06-C03 |
| **Popover** | 6 | A Radix popover with our surface level 3. | `trigger`, `children`, `side?` | default · focus | Surface (BW-02-C01) | BW-06-C04 |
| **TabItem** | 7 | A view tab: icon, title, dirty dot, close button, italic preview state. Draggable to any group. | `title`, `path?`, `icon?`, `active?`, `dirty?`, `preview?`, `onClose` | default · hover · focus · active · disabled | FileIcon (BW-05-C01), Icon (BW-03-C03), Text (BW-02-C02), IconButton (BW-05-C07) | BW-07-C01 |
| **Breadcrumbs** | 7 | Case › folder › file. Middle items collapse into a menu when it overflows. | `items: {label, onClick?}[]` | default · hover · focus | Text (BW-02-C02), Icon (BW-03-C03), Menu (BW-05-C15) | BW-07-C02 |
| **GroupActions** | 7 | Buttons in a group header: split, maximise, float, pop out, more (menu). Each one runs a layout command. | `groupId`, `maximised?`, `floating?`, `popout?` | default · hover · focus · disabled | IconButton (BW-05-C07), Menu (BW-05-C15) | BW-07-C03 |
| **PaneHeader** | 8 | The header inside a dock pane: title and a toolbar slot. | `title`, `subtitle?`, `toolbar?: ReactNode` | default | Text (BW-02-C02) | BW-08-C06 |
| **Toolbar** | 8 | A row of IconButtons in groups, with roving focus (arrow keys). Exports Toolbar and ToolbarGroup. | `label`, `children` | default · focus | IconButton (BW-05-C07), Separator (BW-02-C04) | BW-08-C07 |
| **CopyableValue** | 8 | A value plus a copy button with an inline "Copied" confirmation for `--feedback-duration` (1200ms). | `value: string`, `display?: ReactNode` | default · hover · focus · active | IconButton (BW-05-C07), Mono (BW-02-C03) | BW-08-C08 |
| **Toast** | 8 | A transient message (our skin over sonner). One line, with an optional action. | `tone`, `title`, `action?` | default | Icon (BW-03-C03), Text (BW-02-C02), Button (BW-05-C06) | BW-08-C09 |
| **TableHeaderCell** | 8 | A sortable column header with a sort icon and resize handle. | `label`, `sort?: 'asc'|'desc'|null`, `onSort?`, `align?: 'start'|'end'` | default · hover · focus · active | Text (BW-02-C02), Icon (BW-03-C03) | BW-08-C10 |
| **Callout** | 8 | An inline note box (info, warning, danger, missing-receipt) for Markdown and the inspector. | `tone: 'info'|'warning'|'danger'|'missing'`, `title?`, `children` | default | Icon (BW-03-C03), Text (BW-02-C02) | BW-08-C11 |
| **PropertyRow** | 9 | A `label : value` pair in the inspector. The value slot takes any atom. | `label`, `children`, `copyValue?: string` | default · hover · empty | Text (BW-02-C02), CopyableValue (BW-08-C08) | BW-09-C03 |
| **EntityChip** | 9 | A clickable entity (wallet, token, tx, program) that opens it in a tab. | `kind`, `id`, `label?`, `evidence?: EvidenceKind`, `onOpen` | default · hover · focus · active · disabled | Icon (BW-03-C03), Address (BW-08-C02), EvidenceTag (BW-09-C01) | BW-09-C04 |
| **ReceiptChip** | 9 | A source reference (OBS-014, a tx signature, a URL). The missing state is dashed and shown in the danger tone. | `sourceId`, `sourceType: 'obs'|'tx'|'url'|'file'`, `missing?: boolean`, `onOpen` | default · hover · focus · active · error | Icon (BW-03-C03), Mono (BW-02-C03), MiddleTruncate (BW-08-C01) | BW-09-C05 |
| **ClaimRow** | 9 | One claim: EvidenceTag, text, Confidence, ReceiptChips. Missing receipt shows as a gap. | `text`, `tier`, `confidence`, `receipts: {id,type,missing?}[]`, `onOpen` | default · hover · focus · active · error | EvidenceTag (BW-09-C01), Confidence (BW-09-C02), ReceiptChip (BW-09-C05), Text (BW-02-C02) | BW-09-C06 |
| **Legend** | 11 | A key for colours and line styles in a viz view. | `items: {label, token, shape}[]` | default · hover | Swatch (BW-03-C01), Text (BW-02-C02) | BW-11-C02 |
| **FilterGroup** | 11 | A titled list of checkable values with counts and swatches (node kinds, edge kinds, tiers). | `title`, `options: {value,label,count,token?}[]`, `selected`, `onChange` | default · hover · focus · disabled · empty | Icon (BW-03-C03), Swatch (BW-03-C01), Text (BW-02-C02), Badge (BW-05-C02) | BW-11-C03 |
| **ColorGroupRow** | 11 | One colour-group rule: query text, swatch from the group palette, move up/down, delete. | `query`, `token`, `onChange`, `onMove`, `onRemove` | default · hover · focus · error | TextInput (BW-06-C01), Swatch (BW-03-C01), IconButton (BW-05-C07) | BW-11-C04 |
| **FilterChip** | 13 | A removable filter: time window, entity or tag. | `label`, `onRemove`, `icon?` | default · hover · focus · active | Icon (BW-03-C03), Text (BW-02-C02), IconButton (BW-05-C07) | BW-13-C01 |
| **Dialog** | 17 | A Radix dialog, used only for confirmations and permission prompts (never for content). | `title`, `description?`, `confirm`, `cancel`, `danger?` | default · focus · loading | Surface (BW-02-C01), Text (BW-02-C02), Button (BW-05-C06) | BW-17-C01 |
| **PivotBar** | 17 | One-click pivots for the selected entity (Funders, Siblings, Timing), each with its credit estimate. | `entityId`, `pivots: {id,label,estimate}[]`, `onRun` | default · hover · focus · active · disabled · loading | Button (BW-05-C06), Amount (BW-08-C03), Tooltip (BW-03-C02) | BW-17-C02 |
| **TraceStep** | 17 | One step of a trace: number, action, params, result count, diff vs last run, cost, status. | `index`, `action`, `params`, `count`, `diff?`, `cost`, `status: 'idle'|'running'|'done'|'error'` | default · hover · loading · error | Text (BW-02-C02), Mono (BW-02-C03), Badge (BW-05-C02), Amount (BW-08-C03), Spinner (BW-05-C04) | BW-17-C03 |
| **LogEntry** | 17 | One analyst-log line: time, action, linked ids, cost, reason. | `time`, `action`, `ids`, `cost?`, `reason?` | default · hover · empty | Timestamp (BW-08-C04), Text (BW-02-C02), Mono (BW-02-C03), Amount (BW-08-C03) | BW-17-C04 |
| **CostMeter** | 17 | Credits spent against the case budget, plus the pending estimate. Warning tone near the limit. | `spent`, `budget`, `pending?` | default · hover · error | Amount (BW-08-C03), ProgressBar (BW-16-C01), Tooltip (BW-03-C02) | BW-17-C05 |
| **SegmentedControl** | 18 | A small set of exclusive options (modes, view toggles), using Radix ToggleGroup. | `options: {value, label, icon?}[]`, `value`, `onChange` | default · hover · focus · active · disabled | Icon (BW-03-C03), Text (BW-02-C02) | BW-18-C01 |
| **QuickStart** | 19 | Paste a wallet, token or tx: detects the kind, shows it, and offers 'Start first pass' with its cost. | `value`, `onChange`, `detected?: {kind, valid}`, `onStart`, `estimate?` | default · focus · loading · error · disabled | TextInput (BW-06-C01), Button (BW-05-C06), Address (BW-08-C02), Amount (BW-08-C03) | BW-19-C02 |
| **GuideStep** | 19 | A step in a guided walkthrough: number, title, plain explanation, action, done mark. | `index`, `title`, `body`, `action?`, `done?` | default · active · disabled | Text (BW-02-C02), Button (BW-05-C06), Icon (BW-03-C03) | BW-19-C03 |
| **SignalExplainer** | 19 | Next to a signal: what it means in plain words, what it doesn't prove, usual tier, glossary links. | `signalId`, `compact?` | default · hover · empty | Text (BW-02-C02), EvidenceTag (BW-09-C01), GlossaryTerm (BW-19-C01) | BW-19-C04 |
| **Field** | 20 | Label, control, help text and error message for settings and dialogs. | `label`, `help?`, `error?`, `children` | default · error · disabled | Text (BW-02-C02) | BW-20-C03 |

## Organisms

Bigger, still domain-free pieces. They import molecules and atoms, never other organisms, and never a layout library: their props are our own types, and adapters live in the shell. Views and chrome compose them.

| Name | M | Purpose | Props | States | Uses | Ticket |
|---|---|---|---|---|---|---|
| **FileTree** | 5 | A virtualised tree (react-arborist) with keyboard parity with VS Code, a context menu and a type-ahead. | `nodes: TreeNode[]`, `selectedIds`, `onOpen`, `onSelect`, `loadChildren?` | default · hover · focus · active · disabled · loading · empty · error | TreeRow (BW-05-C09), Menu (BW-05-C15), EmptyState (BW-05-C12), ErrorState (BW-05-C13), LoadingState (BW-05-C14) | BW-05-C17 |
| **CommandPalette** | 6 | Ctrl/Cmd-K for commands and Ctrl/Cmd-P for files (cmdk), with recent items first. | `mode: 'commands'|'files'`, `open`, `onOpenChange` | default · loading · empty · error | SearchField (BW-06-C02), CommandItem (BW-06-C03), EmptyState (BW-05-C12) | BW-06-C05 |
| **TabStrip** | 7 | The custom dockview tab header: overflow menu, scroll, drag affordance, and the GroupActions slot. | `TabStripProps`: `tabs: {id, title, path?, icon?, active, dirty?, preview?}[]`, `onSelect(id)`, `onClose(id)`, `onReorder?(from, to)`, `actions?: ReactNode` (our own type; the dockview adapter lives in `shell/chrome/Workspace`) | default · hover · focus · active | TabItem (BW-07-C01), IconButton (BW-05-C07), Menu (BW-05-C15), GroupActions (BW-07-C03) | BW-07-C04 |
| **DataTable** | 8 | A virtualised table (TanStack Table + Virtual) with sort, column resize, sticky header and numeric alignment. | `columns`, `rows`, `sort?`, `onRowOpen?`, `rowHeight` is fixed by the token | default · hover · focus · active · disabled · loading · empty · error | TableHeaderCell (BW-08-C10), EmptyState (BW-05-C12), ErrorState (BW-05-C13), LoadingState (BW-05-C14) | BW-08-C12 |
| **PropertiesSection** | 9 | Inspector section: the selected item's properties. | `title`, `rows: {label, value}[]` | default · empty · loading | SectionHeader (BW-05-C11), PropertyRow (BW-09-C03), EmptyState (BW-05-C12) | BW-09-C07 |
| **ReceiptsSection** | 9 | Inspector section: receipts behind the selection, with missing receipts shown as gaps. | `receipts: Receipt[]` (plain props) | default · empty · error · loading | SectionHeader (BW-05-C11), ReceiptChip (BW-09-C05), Callout (BW-08-C11) | BW-09-C08 |
| **BacklinksSection** | 9 | Inspector section: notes and entities linking to the selection. | `links: {from, context}[]` | default · empty · loading | SectionHeader (BW-05-C11), ListRow (BW-05-C10), EmptyState (BW-05-C12) | BW-09-C09 |
| **OutlineSection** | 9 | Inspector section: headings of the active Markdown tab. | `headings: {depth, text, id}[]`, `onJump` | default · empty | SectionHeader (BW-05-C11), ListRow (BW-05-C10) | BW-09-C10 |
| **ClaimsSection** | 9 | Inspector section listing claims about the selection, in three separate groups: Observed, Derived, Hypothesis. | `claims: Claim[]` (plain props) | default · empty · loading · error | SectionHeader (BW-05-C11), ClaimRow (BW-09-C06), EmptyState (BW-05-C12) | BW-09-C11 |
| **FilterPanel** | 11 | Generic filter stack: FilterGroups, Sliders and colour-group rules, with reset. | `groups`, `sliders`, `colorGroups?`, `onChange` | default · empty | FilterGroup (BW-11-C03), ColorGroupRow (BW-11-C04), SectionHeader (BW-05-C11) | BW-11-C05 |
| **ExplainSection** | 19 | Inspector section in Start mode: plain-language explanation of the selection's signals and the next suggested step. | `signals: string[]`, `next?: {label, onRun}` | default · empty · loading | SectionHeader (BW-05-C11), SignalExplainer (BW-19-C04), Button (BW-05-C06) | BW-19-C05 |

## Viewers

One file type each, in `packages/viewers`. They may import ui, case-model, themes and icons.

| Name | M | Purpose | Props | States | Uses | Ticket |
|---|---|---|---|---|---|---|
| **CodeViewer** | 8 | CodeMirror 6 read-only (editable for notes later) with the token theme and folding. | `text`, `language`, `readOnly?` | default · loading · empty · error | PaneHeader (BW-08-C06), Toolbar (BW-08-C07), LoadingState (BW-05-C14), ErrorState (BW-05-C13) | BW-08-C13 |
| **MarkdownViewer** | 8 | unified/remark/rehype rendering with GFM, sanitising, Shiki code blocks, wikilinks and claim blocks with tier gutter marks (from M9). In M8 wikilinks render as plain Links; M9 swaps in EntityChip and claim marks. | `source`, `onLinkOpen` | default · loading · empty · error | Callout (BW-08-C11), Link (BW-08-C05) | BW-08-C14 |
| **JsonViewer** | 8 | CodeMirror JSON mode with folding, plus a "copy path" action. | `text` | default · loading · empty · error | CodeViewer parts (BW-08-C13), Toolbar (BW-08-C07) | BW-08-C15 |
| **CsvViewer** | 8 | A CSV or TSV file in a DataTable, with types detected (address, amount, time). | `text`, `delimiter?` | default · loading · empty · error | DataTable (BW-08-C12), Address (BW-08-C02), Amount (BW-08-C03), Timestamp (BW-08-C04) | BW-08-C16 |
| **ImageViewer** | 8 | Image with fit/actual size, zoom and pan. | `src`, `alt` | default · loading · error | Toolbar (BW-08-C07) | BW-08-C17 |
| **ReceiptViewer** | 9 | One transaction or observation receipt: fields, accounts and links to entities. | `receipt: Receipt` | default · loading · empty · error | PropertyRow (BW-09-C03), EntityChip (BW-09-C04), ReceiptChip (BW-09-C05) | BW-09-C12 |
| **AgentCallViewer** | 16 | One agent or API call: request, response, timing, cost and result. | `call: AgentRun` | default · loading · error | PropertyRow (BW-09-C03), CodeViewer (BW-08-C13), Amount (BW-08-C03), Timestamp (BW-08-C04) | BW-16-C02 |
| **QueryResultViewer** | 17 | Result of a pivot, query or trace: DataTable plus a header with the query, counts, cost and 'save as query'. | `result: QueryResult` | default · loading · empty · error | DataTable (BW-08-C12), PaneHeader (BW-08-C06), Toolbar (BW-08-C07), Amount (BW-08-C03) | BW-17-C06 |

## Viz parts and views

In `packages/viz`. Parts are small chart pieces; views are dock tabs that read the shared store.

| Name | M | Purpose | Props | States | Uses | Ticket |
|---|---|---|---|---|---|---|
| **VizTooltip** | 11 | The hover readout for every chart: same layout everywhere. | `rows: {label, value}[]`, `x`, `y` | default | – | BW-11-C06 |
| **GraphView** | 11 | Obsidian-style knowledge graph over the index: local (depth 1–3 around the selection) or global, with FilterPanel, colour groups and the shared camera. | reads the graph projection and selection store | default · loading · empty · error | FilterPanel (BW-11-C05), Legend (BW-11-C02), VizTooltip (BW-11-C06) | BW-11-C07 |
| **Scrubber** | 12 | Time cursor, play/pause and step for replay, bound to the shared time window. | `domain: [t0,t1]`, `value`, `playing`, `onChange` | default · hover · focus · active · disabled | IconButton (BW-05-C07), Timestamp (BW-08-C04) | BW-12-C01 |
| **OperationMap** | 12 | sigma.js map of entities and funds/signs-for edges from the knowledge graph, with replay and the shared camera controls. | reads the operation projection and selection store | default · loading · empty · error | Toolbar (BW-08-C07), Legend (BW-11-C02), Scrubber (BW-12-C01) | BW-12-C02 |
| **VizAxis** | 13 | Axis ticks and labels styled from tokens (visx axis). | `scale`, `orientation`, `format?` | default | – | BW-13-C02 |
| **TimelineView** | 13 | Events on a time axis. Brushing sets the shared time window. | reads the viz store | default · loading · empty · error | VizAxis (BW-13-C02), VizTooltip (BW-11-C06), FilterChip (BW-13-C01) | BW-13-C03 |
| **HeatmapView** | 14 | Activity by wallet × time bucket, or funder × cohort. | `rowsBy`, `bucket: 'hour'|'day'` | default · loading · empty · error | VizAxis (BW-13-C02), VizTooltip (BW-11-C06), Legend (BW-11-C02) | BW-14-C01 |
| **SankeyView** | 15 | Value flow from funders through hubs to exits, with totals reconciled to the lamport. | `unit`, `minFlow?` | default · loading · empty · error | VizTooltip (BW-11-C06), Legend (BW-11-C02) | BW-15-C01 |
| **WaterfallView** | 16 | One bar per agent or API call: start, duration, cost and result, with a totals row. | reads `agent-runs.jsonl` via the store | default · loading · empty · error | VizAxis (BW-13-C02), VizTooltip (BW-11-C06), Amount (BW-08-C03), Badge (BW-05-C02) | BW-16-C03 |

## Shell views

App-level views in `packages/shell/src/views`. Like viewers and viz views, each one is a dockview panel: it can be dragged, split, stacked, hidden to the ActivityBar, maximised or popped out.

| Name | M | Purpose | Props | States | Uses | Ticket |
|---|---|---|---|---|---|---|
| **Explorer** | 5 | The case's files as a tree, from the active CaseSource. | none | default · loading · empty · error | FileTree (BW-05-C17), BW-05-03 | BW-05-C18 |
| **Search** | 6 | Filename and content search over the open case, results grouped by file. | none | default · loading · empty · error | SearchField (BW-06-C02), ListRow (BW-05-C10), BW-06-04 | BW-06-C06 |
| **Inspector** | 9 | Properties, Claims, Receipts, Backlinks and Outline for the current selection. A normal view: it can be moved, stacked, hidden or popped out. | none | default · empty · loading | PropertiesSection (BW-09-C07), ClaimsSection (BW-09-C11), ReceiptsSection (BW-09-C08), BacklinksSection (BW-09-C09), OutlineSection (BW-09-C10) | BW-09-C13 |
| **Entities** | 9 | Wallets, tokens, programs and txs in the case, filterable by kind and tier. | none | default · loading · empty · error | ListRow (BW-05-C10), EntityChip (BW-09-C04), SearchField (BW-06-C02) | BW-09-C14 |
| **Unresolved** | 9 | Wikilinks and receipts that point at nothing yet, with their sources; click jumps to the source. | none | default · empty | ListRow (BW-05-C10), Callout (BW-08-C11), BW-04-15 | BW-09-C15 |
| **Runs** | 16 | Agent runs grouped by tool and result, with totals. | none | default · loading · empty · error | ListRow (BW-05-C10), Badge (BW-05-C02), BW-16-01 | BW-16-C04 |
| **SavedQueries** | 17 | Saved queries and traces in the case, runnable with one click, with last-run time and cost. | none | default · empty · error | ListRow (BW-05-C10), TraceStep (BW-17-C03), BW-17-05, BW-17-06 | BW-17-C07 |
| **AnalystLog** | 17 | The analyst log, newest first, filterable by action and entity. | none | default · empty · loading | LogEntry (BW-17-C04), SearchField (BW-06-C02), BW-17-08 | BW-17-C08 |
| **Guide** | 19 | The guided walkthrough for the sample case or a first pass, step by step. | none | default · empty | GuideStep (BW-19-C03), QuickStart (BW-19-C02), BW-19-03 | BW-19-C06 |
| **Glossary** | 19 | Searchable glossary of terms, linked from every GlossaryTerm. | none | default · empty | SearchField (BW-06-C02), ListRow (BW-05-C10), BW-19-04 | BW-19-C07 |

## Chrome

The fixed frame in `packages/shell/src/chrome`: three bars and the Workspace (the one dockview instance). Built through concern tickets, not component tickets.

| Name | M | Purpose | Props | States | Uses | Ticket |
|---|---|---|---|---|---|---|
| **TitleBar** | 2 | Case name, breadcrumbs, palette trigger, mode switch, layout menu. Window drag area on desktop. | none (reads shell state) | default | Breadcrumbs (BW-07-C02), IconButton (BW-05-C07), SegmentedControl (BW-18-C01) | via concern tickets |
| **ActivityBar** | 2 | 48px rail listing every registered view: click shows or focuses it, a dot marks hidden views, drag a view out onto the Workspace. Bottom bar on mobile. | none | default | ActivityBarItem (BW-05-C16) | via concern tickets |
| **StatusBar** | 2 | 24px row of StatusBarItems: source, case clock, selection count, credit meter, theme, sync. | none | default | StatusBarItem (BW-03-C04), CostMeter (BW-17-C05) | via concern tickets |
| **Workspace** | 2 | The one dockview instance between the bars. Every view lives in its layout tree; the default arrangement is just its starting JSON. Uses dockview's default tab header until TabStrip and GroupActions land in M7. | none (reads layout state) | default · empty | – | via concern tickets |

## Modes

Layout presets in `packages/shell/src/modes`. Data (layout envelopes), not components, so they can't add chrome.

| Name | M | Purpose | Props | States | Uses | Ticket |
|---|---|---|---|---|---|---|
| **Investigate** | 18 | Map, timeline, Sankey and heatmap in the dock, Explorer in the sidebar, inspector on receipts. | preset envelope | default | – | via concern tickets |
| **Review** | 18 | A note beside its source, Entities in the sidebar, inspector on receipts and backlinks. | preset envelope | default | – | via concern tickets |
| **Publish** | 18 | Draft and preview. The inspector lists every claim with its receipt and flags unsupported ones. | preset envelope | default | – | via concern tickets |
| **AgentOps** | 18 | Waterfall plus a cost rollup, a Runs list in the sidebar, the inspector on the selected call. | preset envelope | default | – | via concern tickets |
| **Start** | 19 | QuickStart and Guide in the centre, Inspector with ExplainSection on the right. First-launch default. | preset envelope | default | – | via concern tickets |
