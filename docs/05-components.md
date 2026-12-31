# 05 · Component inventory

Every component in the workstation, by layer. If it's not on this list, it doesn't exist yet, and adding one starts with a PR to this file (see 12-agent-rules).

Everything that shows inside the Workspace (shell views, viewers and viz views) is a **view**: a dockview panel the user can drag, split, stack, hide, maximise or pop out. There are no fixed slots; see 08-guardrails.

States use the eight standard names: `default`, `hover`, `focus`, `active`, `disabled`, `loading`, `empty`, `error`. Each listed state gets its own story, and the `AllStates` story renders them side by side for the visual snapshot. **This inventory wins:** a state that isn't listed doesn't apply, so don't invent it. The four interactive states in 08-guardrails (hover, focus, active, disabled) apply only to the interactive atoms (Button, IconButton, Link, Slider, Checkbox, Switch), and their rows list all four; the generator fails if one is missing.

No component depends on a component from a later milestone; the generator fails if one does. Chrome rows are the exception: their "Uses" column is the final composition, and each piece is wired in by the concern ticket in that piece's milestone (for example TitleBar content in M9, the mode switch in M17).

"M" is the milestone where the component is first needed and built. "Ticket" links into the task catalog.

| Layer | Count | Lives in |
|---|---|---|
| Atoms | 29 | `packages/ui/src/atoms` |
| Molecules | 42 | `packages/ui/src/molecules` |
| Organisms | 12 | `packages/ui/src/organisms` |
| Viewers | 9 | `packages/viewers/src` |
| Viz parts and views | 11 | `packages/viz/src/{parts,views}` |
| Shell views | 10 | `packages/shell/src/views` |
| Chrome | 4 | `packages/shell/src/chrome` |
| Modes | 5 | `packages/shell/src/modes` |
| **Total** | **122** | |

## Atoms

The smallest pieces. They import only tokens, icons and one Radix primitive at most. Allowed atom-to-atom imports: `Icon`, `VisuallyHidden`, `Spinner`, `Tooltip`. Atoms take plain props and never know about cases.

| Name | M | Purpose | Props | States | Uses | Ticket |
|---|---|---|---|---|---|---|
| **Surface** | 2 | A box at one of four elevation levels (`--surface-0` to `--surface-3`; level 3 also gets `--shadow-popover`). It's the only way to set a background and border. | `level: 0|1|2|3`, `bordered?: boolean`, `as?: ElementType`, `children` | default | – | BW-02-C01 |
| **Text** | 2 | Text on the type scale, with no free font sizes. | `size: 'xs'|'sm'|'md'|'lg'|'h2'|'h1'`, `weight?: 'regular'|'semibold'`, `tone?: 'default'|'muted'|'faint'|'accent'|'danger'|'success'`, `truncate?: boolean`, `as?` | default · disabled | – | BW-02-C02 |
| **Mono** | 2 | Monospace text with tabular digits, for code-like values. | `size: 'xs'|'sm'|'md'`, `tone?`, `children` | default · disabled | – | BW-02-C03 |
| **Separator** | 2 | A `--border-width` rule in `--border` between groups of items. | `orientation: 'horizontal'|'vertical'`, `inset?: 0|1|2` | default | – | BW-02-C04 |
| **ScrollArea** | 2 | A scroll container with `--scrollbar-size` scrollbars in `--scrollbar-thumb` / `--scrollbar-thumb-hover` on a transparent track, shown while the pointer is over it (Radix ScrollArea). | `axis?: 'y'|'x'|'both'`, `children`, `viewportRef?`, `viewport?` (what else the scrolling element is) | default · hover | – | BW-02-C05 |
| **VisuallyHidden** | 2 | Content for screen readers only. | `children` | default | – | BW-02-C06 |
| **Swatch** | 3 | A colour sample for the theme picker and legends. | `token: ColorToken`, `size?: 'sm'|'md'`, `shape?: 'square'|'circle'|'line'` | default | – | BW-03-C01 |
| **Tooltip** | 3 | A Radix tooltip: `--tooltip-delay` (500ms) first delay, then instant for `--tooltip-skip` (800ms) while moving between triggers. | `content: ReactNode`, `side?`, `kbd?: string[]`, `children` | default · focus | – | BW-03-C02 |
| **Icon** | 3 | Renders a UI icon by name from the icon registry. This is the only way to draw a UI icon. | `name: IconName`, `size?: 'sm'|'md'|'lg'` (14/16/20), `tone?`, `label?: string` (omitted means aria-hidden) | default · disabled | BW-03-08 | BW-03-C03 |
| **FileIcon** | 7 | The glyph for a file, in the colour of its kind, or for a folder. | `path: string`, `kind: 'file'|'folder'`, `open?: boolean`, `size?: 'sm'|'md'` | default | Icon (BW-03-C03), BW-03-08 | BW-07-C01 |
| **Badge** | 6 | A small count or label. | `tone?: 'neutral'|'accent'|'danger'|'warning'|'success'`, `children` | default | – | BW-06-C01 |
| **StatusDot** | 7 | A `--dot-size` (6px) state dot. No animation. | `tone`, `pulse?: boolean`, `label: string` | default · loading | – | BW-07-C02 |
| **Spinner** | 7 | A `--spinner-sm` or `--spinner-md` (12 or 16px) activity indicator. Reduced motion shows a static ring. | `size?: 'sm'|'md'`, `label?: string` | loading | – | BW-07-C03 |
| **Skeleton** | 7 | A placeholder block while loading. | `width?: string`, `height?: SizeToken`, `lines?: number` | loading | – | BW-07-C04 |
| **Button** | 7 | A text button. | `variant: 'primary'|'secondary'|'ghost'|'danger'`, `size?: 'sm'|'md'`, `iconStart?: IconName`, `iconEnd?: IconName`, `loading?`, `disabled?`, `onClick` | default · hover · focus · active · disabled · loading | – | BW-07-C05 |
| **IconButton** | 6 | A square icon-only button. `label` is required and drives the tooltip and aria-label. | `icon: IconName`, `label: string`, `kbd?: string[]`, `size?: 'sm'|'md'`, `pressed?: boolean`, `loading?`, `disabled?` | default · hover · focus · active · disabled · loading | – | BW-06-C02 |
| **Kbd** | 7 | Keys that do what stands beside them, one chip a key, named as on this machine. | `keys: string[]` | default | – | BW-07-C06 |
| **TextInput** | 6 | A single-line input. | `value`, `onChange`, `placeholder?`, `size?: 'sm'|'md'`, `iconStart?`, `invalid?`, `disabled?` | default · hover · focus · disabled · error | – | BW-06-C03 |
| **MiddleTruncate** | 8 | Middle ellipsis (`GeUn…a1F3`), with the full value kept for copy and the tooltip. | `value: string`, `head?: number` (4), `tail?: number` (4) | default | – | BW-08-C01 |
| **Amount** | 9 | A number with its unit: fixed decimals per unit, tabular digits, sign tone. Takes a bigint in the base unit of its asset (lamports for SOL, wei for ETH on Base) and the decimals of that asset. | `value: bigint|string|number`, `unit: 'SOL'|'lamports'|'ETH'|'wei'|'USD'|'token'|'credits'`, `decimals?`, `signed?`, `symbol?` (what a token is called), `brief?` (cut to a glance and never rounded, the whole amount in its title), `size?: 'sm'|'lg'` | default · empty | – | BW-09-C02 |
| **Timestamp** | 6 | A time value in absolute, relative or clock form, with the zone label shown. | `value: string|number`, `format?: 'abs'|'rel'|'clock'`, `tz?: 'WAT'|'UTC'` | default · empty | – | BW-06-C04 |
| **Link** | 9 | An internal or external link. External links get an icon and open in a new tab. | `href`, `external?: boolean`, `children` | default · hover · focus · active · disabled | – | BW-09-C03 |
| **EvidenceTag** | 9 | Marks a claim as observed, derived or hypothesis, with a mark that is full, half full or empty, and its word, so it's never colour-only. | `kind: 'observed'|'derived'|'hypothesis'`, `compact?: boolean` | default | – | BW-09-C04 |
| **Confidence** | 9 | Confidence 0–1 shown as a two-digit number plus a 4-step bar. Never colour alone. | `value: number|'high'|'medium'|'low'|null` (a word stays a word; null: none given, shown as a gap), `size?: 'sm'|'md'` | default · empty | – | BW-09-C05 |
| **Slider** | 6 | Radix slider, single or range, for confidence and time filters. Shows values in Mono. | `value: number|[number,number]`, `min`, `max`, `step`, `onChange`, `label`, `format?` | default · hover · focus · active · disabled | – | BW-06-C05 |
| **ProgressBar** | 10 | Determinate or indeterminate progress. | `value?: number` (0–1, omitted means indeterminate), `label` | default · loading | – | BW-10-C01 |
| **GlossaryTerm** | 15 | Dotted-underline term with a one-line tooltip definition; click opens it in the Glossary view. | `termId`, `children` | default · hover · focus | – | BW-15-C01 |
| **Checkbox** | 16 | A Radix checkbox. | `checked: boolean|'indeterminate'`, `onCheckedChange`, `disabled?`, `label` | default · hover · focus · active · disabled | – | BW-16-C01 |
| **Switch** | 16 | A Radix switch for settings. | `checked`, `onCheckedChange`, `disabled?`, `label` | default · hover · focus · active · disabled | – | BW-16-C02 |

## Molecules

A few atoms with one job. They import atoms and may compose other molecules (for example Breadcrumbs uses Menu), as long as the molecule import graph stays acyclic; dependency-cruiser's `no-circular` rule enforces that. `Menu` and `Toolbar` export a small family from one folder.

| Name | M | Purpose | Props | States | Uses | Ticket |
|---|---|---|---|---|---|---|
| **Address** | 9 | An on-chain address or signature: Mono plus MiddleTruncate. Display only. | `value: string`, `kind?: 'wallet'|'token'|'program'|'tx'`, `head?`, `tail?` | default · hover · empty | Mono (BW-02-C03), MiddleTruncate (BW-08-C01), Tooltip (BW-03-C02) | BW-09-C01 |
| **StatusBarItem** | 3 | Icon plus text in the status bar, optionally clickable, with a tooltip. | `icon?`, `children`, `tooltip?`, `onClick?` | default · hover · focus · active | Icon (BW-03-C03), Text (BW-02-C02), Tooltip (BW-03-C02) | BW-03-C04 |
| **ThemeOption** | 3 | A row in the theme picker: swatch strip, name and polarity. | `themeId`, `name`, `polarity: 'dark'|'light'`, `swatches: ColorToken[]`, `selected?` | default · hover · focus · active | Swatch (BW-03-C01), Text (BW-02-C02) | BW-03-C05 |
| **TreeRow** | 7 | One row of the tree: indent, a chevron or a FileIcon, the name, and what stands at the end when it is asked. | `depth`, `label`, `path`, `kind`, `expanded?`, `selected?`, `focused?`, `decorations?: ReactNode` | default · hover · focus · active | FileIcon (BW-07-C01), Icon (BW-03-C03), Text (BW-02-C02) | BW-07-C07 |
| **ListRow** | 7 | A generic row: icon, primary and secondary text, trailing meta. | `icon?`, `primary`, `secondary?`, `meta?`, `selected?` | default · hover · focus · active · disabled | Icon (BW-03-C03), Text (BW-02-C02) | BW-07-C08 |
| **SectionHeader** | 6 | A collapsible header for sidebar and inspector sections, with an action slot. The chevron shows with the pointer or the keyboard, and stays when it is shut. | `title`, `collapsed?`, `onToggle`, `actions?: ReactNode`, `count?: number` | default · hover · focus · active | Icon (BW-03-C03) | BW-06-C06 |
| **EmptyState** | 7 | Icon, one-line title, body and an optional action. Used by every pane. | `icon`, `title`, `body?`, `action?: {label, onClick}` | empty | Icon (BW-03-C03), Text (BW-02-C02), Button (BW-07-C05) | BW-07-C09 |
| **ErrorState** | 7 | Icon, title, copyable error detail and a retry action. | `title`, `detail?: string`, `onRetry?` | error | Icon (BW-03-C03), Text (BW-02-C02), Button (BW-07-C05), Mono (BW-02-C03) | BW-07-C10 |
| **LoadingState** | 7 | Skeleton rows. Shows a label only after 300ms, to avoid flashing. | `rows?: number`, `label?` | loading | Skeleton (BW-07-C04), Text (BW-02-C02) | BW-07-C11 |
| **Menu** | 7 | Radix dropdown and context menus. Exports Menu, ContextMenu, MenuItem, MenuCheckboxItem, MenuSeparator and MenuSub. | `items` or children, with MenuItem taking `icon?`, `label`, `kbd?`, `disabled?`, `danger?` | default · hover · focus · disabled | Icon (BW-03-C03), Text (BW-02-C02), Kbd (BW-07-C06), Separator (BW-02-C04) | BW-07-C12 |
| **ActivityBarItem** | 7 | One view in the ActivityBar: its glyph, a mark while it is the one in use, a dot when it is put away; draggable onto the Workspace. | `viewId`, `icon`, `label`, `place` (shown, behind or hidden), `active?`, `kbd?`, `bar?` (side or bottom), `onClick` | default · hover · focus · active | Icon (BW-03-C03), Tooltip (BW-03-C02) | BW-07-C13 |
| **SearchField** | 7 | TextInput plus a search icon, clear button and a Kbd hint. How a search is going is said beside its results. | `value`, `onChange`, `label`, `kbd?`, `invalid?`, `onKeyDown?`, `ref?` | default · hover · focus · active · error | TextInput (BW-06-C03), IconButton (BW-06-C02), Kbd (BW-07-C06) | BW-07-C14 |
| **CommandItem** | 7 | A row of the palette: a command or a file, the letters typed marked in its title, and its keys. | `title`, `marks?`, `icon?`, `path?`, `category?`, `kbd?` | default · active · disabled | Icon (BW-03-C03), FileIcon (BW-07-C01), Kbd (BW-07-C06) | BW-07-C15 |
| **Popover** | 7 | A Radix popover with our surface level 3. | `trigger`, `children`, `side?` | default · focus | Surface (BW-02-C01) | BW-07-C16 |
| **TabItem** | 7 | A view tab: icon, title, dirty dot, close button, italic preview state. Draggable to any group. | `title`, `path?`, `icon?`, `active?`, `dirty?`, `preview?`, `onClose` | default · hover · focus · active · disabled | FileIcon (BW-07-C01), Icon (BW-03-C03), Text (BW-02-C02), IconButton (BW-06-C02) | BW-07-C17 |
| **Breadcrumbs** | 7 | Case › folder › file. Not built: a file says its path on its own tab. | `items: {label, onClick?}[]` | default · hover · focus | Text (BW-02-C02), Icon (BW-03-C03), Menu (BW-07-C12) | BW-07-C18 |
| **GroupActions** | 7 | Buttons in a group header: split, maximise, float, pop out, more (menu). Each one runs a layout command. | `groupId`, `maximised?`, `floating?`, `popout?` | default · hover · focus · disabled | IconButton (BW-06-C02), Menu (BW-07-C12) | BW-07-C19 |
| **PaneHeader** | 9 | The header inside a dock pane: title and a toolbar slot. | `title`, `subtitle?`, `toolbar?: ReactNode` | default | Text (BW-02-C02) | BW-09-C06 |
| **Toolbar** | 6 | A row of IconButtons in groups, with roving focus (arrow keys). Exports Toolbar and ToolbarGroup. | `label`, `children` | default · focus | IconButton (BW-06-C02), Separator (BW-02-C04) | BW-06-C07 |
| **CopyableValue** | 9 | A value plus a copy button with an inline "Copied" confirmation for `--feedback-duration` (1200ms). The button shows with the pointer or the keyboard. `CopyButton` is the button alone. | `value: string`, `display?: ReactNode` | default · hover · focus · active | IconButton (BW-06-C02), Mono (BW-02-C03) | BW-09-C07 |
| **Toast** | 9 | A transient message (our skin over sonner). One line, with an optional action. | `tone`, `title`, `action?` | default | Icon (BW-03-C03), Text (BW-02-C02), Button (BW-07-C05) | BW-09-C08 |
| **TableHeaderCell** | 9 | A sortable column header with a sort icon and resize handle. | `label`, `sort?: 'asc'|'desc'|null`, `onSort?`, `align?: 'start'|'end'` | default · hover · focus · active | Text (BW-02-C02), Icon (BW-03-C03) | BW-09-C09 |
| **Callout** | 8 | An inline note box (info, warning, danger, missing-receipt) for Markdown and the inspector. | `tone: 'info'|'warning'|'danger'|'missing'`, `title?`, `children` | default | Icon (BW-03-C03), Text (BW-02-C02) | BW-08-C02 |
| **PropertyRow** | 9 | A `label : value` pair in the inspector. The value slot takes any atom. | `label`, `children`, `copyValue?: string` | default · hover · empty | Text (BW-02-C02), CopyableValue (BW-09-C07) | BW-09-C10 |
| **EntityChip** | 9 | A clickable entity (wallet, token, tx, program) that opens it in a tab. | `kind`, `id`, `label?`, `evidence?: EvidenceKind`, `onOpen` | default · hover · focus · active · disabled | Icon (BW-03-C03), Address (BW-09-C01), EvidenceTag (BW-09-C04) | BW-09-C11 |
| **ReceiptChip** | 8 | A source reference (OBS-014, a tx signature, a URL). The missing state is dashed and shown in the danger tone. | `sourceId`, `sourceType: 'obs'|'tx'|'url'|'file'`, `missing?: boolean`, `onOpen` | default · hover · focus · active · error | Icon (BW-03-C03), Mono (BW-02-C03), MiddleTruncate (BW-08-C01), Tooltip (BW-03-C02) | BW-08-C03 |
| **ClaimRow** | 9 | One claim, whole and pressable: its words, then one quiet line with its name, how sure it is and how many receipts it has. A missing one is counted in red. | `text`, `name?`, `tier`, `confidence: number|'high'|'medium'|'low'|null`, `receipts: {id,type,missing?}[]`, `onOpen` | default · hover · focus · active · error | Confidence (BW-09-C05), Mono (BW-02-C03), Text (BW-02-C02) | BW-09-C12 |
| **Legend** | 6 | A key for colours and line styles in a viz view. | `items: {label, token, shape}[]` | default · hover | Swatch (BW-03-C01), Text (BW-02-C02) | BW-06-C08 |
| **FilterGroup** | 6 | A titled list of checkable values with counts and swatches (node kinds, edge kinds, tiers). | `title`, `options: {value,label,count,token?}[]`, `selected`, `onChange` | default · hover · focus · disabled · empty | Icon (BW-03-C03), Swatch (BW-03-C01), Text (BW-02-C02), Badge (BW-06-C01) | BW-06-C09 |
| **ColorGroupRow** | 6 | One colour-group rule: query text, swatch from the group palette, move up/down, delete. | `query`, `token`, `onChange`, `onMove`, `onRemove` | default · hover · focus · error | TextInput (BW-06-C03), Swatch (BW-03-C01), IconButton (BW-06-C02) | BW-06-C10 |
| **FilterChip** | 6 | A removable filter: time window, entity or tag. | `label`, `onRemove`, `icon?` | default · hover · focus · active | Icon (BW-03-C03), Text (BW-02-C02), IconButton (BW-06-C02) | BW-06-C11 |
| **Dialog** | 11 | A Radix dialog, used only for confirmations and permission prompts (never for content). | `title`, `description?`, `confirm`, `cancel`, `danger?` | default · focus · loading | Surface (BW-02-C01), Text (BW-02-C02), Button (BW-07-C05) | BW-11-C01 |
| **PivotBar** | 11 | One-click pivots for the selected entity (Funders, Siblings, Timing), each with its credit estimate. | `entityId`, `pivots: {id,label,estimate}[]`, `onRun` | default · hover · focus · active · disabled · loading | Button (BW-07-C05), Amount (BW-09-C02), Tooltip (BW-03-C02) | BW-11-C02 |
| **TraceStep** | 11 | One step of a trace: number, action, params, result count, diff vs last run, cost, status. | `index`, `action`, `params`, `count`, `diff?`, `cost`, `status: 'idle'|'running'|'done'|'error'` | default · hover · loading · error | Text (BW-02-C02), Mono (BW-02-C03), Badge (BW-06-C01), Amount (BW-09-C02), Spinner (BW-07-C03) | BW-11-C03 |
| **LogEntry** | 11 | One analyst-log line: time, action, linked ids, cost, reason. | `time`, `action`, `ids`, `cost?`, `reason?` | default · hover · empty | Timestamp (BW-06-C04), Text (BW-02-C02), Mono (BW-02-C03), Amount (BW-09-C02) | BW-11-C04 |
| **CostMeter** | 11 | Credits spent against the case budget, plus the pending estimate. Warning tone near the limit. | `spent`, `budget`, `pending?` | default · hover · error | Amount (BW-09-C02), ProgressBar (BW-10-C01), Tooltip (BW-03-C02) | BW-11-C05 |
| **SegmentedControl** | 13 | A small set of exclusive options (modes, view toggles), using Radix ToggleGroup. | `options: {value, label, icon?}[]`, `value`, `onChange` | default · hover · focus · active · disabled | Icon (BW-03-C03), Text (BW-02-C02) | BW-13-C01 |
| **QuickStart** | 15 | Paste a wallet, token or tx: detects the kind, shows it, and offers 'Start first pass' with its cost. | `value`, `onChange`, `detected?: {kind, valid}`, `onStart`, `estimate?` | default · focus · loading · error · disabled | TextInput (BW-06-C03), Button (BW-07-C05), Address (BW-09-C01), Amount (BW-09-C02) | BW-15-C02 |
| **GuideStep** | 15 | A step in a guided walkthrough: number, title, plain explanation, action, done mark. | `index`, `title`, `body`, `action?`, `done?` | default · active · disabled | Text (BW-02-C02), Button (BW-07-C05), Icon (BW-03-C03) | BW-15-C03 |
| **SignalExplainer** | 15 | Next to a signal: what it means in plain words, what it doesn't prove, usual tier, glossary links. | `signalId`, `compact?` | default · hover · empty | Text (BW-02-C02), EvidenceTag (BW-09-C04), GlossaryTerm (BW-15-C01) | BW-15-C04 |
| **Field** | 16 | Label, control, help text and error message for settings and dialogs. | `label`, `help?`, `error?`, `children` | default · error · disabled | Text (BW-02-C02) | BW-16-C03 |
| **SubjectHeader** | 9 | What a pane is about: its kind, one large name, a line of marks and a line of why, with copy and close. | `kind`, `title: ReactNode`, `words?` (a sentence, set to be read), `mono?`, `marks?`, `note?`, `copyValue?`, `onClose?` | default | IconButton (BW-06-C02), CopyableValue (BW-09-C07), Text (BW-02-C02) | BW-09-C27 |

## Organisms

Bigger, still domain-free pieces. They import molecules and atoms, never other organisms, and never a layout library: their props are our own types, and adapters live in the shell. Views and chrome compose them.

| Name | M | Purpose | Props | States | Uses | Ticket |
|---|---|---|---|---|---|---|
| **FileTree** | 7 | A tree of files that draws only the rows in view, moved through with the keys of VS Code and a type-ahead. The folders a row is in stay at the top. | `nodes: TreeNode[]`, `label`, `expanded`, `onExpandedChange`, `selected?`, `onOpen(path, {pin})`, `viewportRef?` | default · hover · focus · active | ScrollArea (BW-02-C05), TreeRow (BW-07-C07) | BW-07-C20 |
| **CommandPalette** | 7 | Type a few letters, press Enter (cmdk in a Radix dialog). It shows groups of items; whoever opens it does the finding. | `open`, `onOpenChange`, `label`, `placeholder`, `query`, `onQueryChange`, `groups`, `onPick`, `note?` | default · active · loading · empty · error | CommandItem (BW-07-C15), Text (BW-02-C02), VisuallyHidden (BW-02-C06) | BW-07-C21 |
| **TabStrip** | 7 | The custom dockview tab header: overflow menu, scroll, drag affordance, and the GroupActions slot. | `TabStripProps`: `tabs: {id, title, path?, icon?, active, dirty?, preview?}[]`, `onSelect(id)`, `onClose(id)`, `onReorder?(from, to)`, `actions?: ReactNode` (our own type; the dockview adapter lives in `shell/chrome/Workspace`) | default · hover · focus · active | TabItem (BW-07-C17), IconButton (BW-06-C02), Menu (BW-07-C12), GroupActions (BW-07-C19) | BW-07-C22 |
| **DataTable** | 9 | Rows and columns, of which only those in view are drawn (ADR-049). The header stays, a column can be sorted by, and numbers line up at the end. | `label`, `columns: {key, title, align?, width, cell, compare?}[]`, `rows`, `number?` (a row by its line in the file), `place?` | default · hover · focus | Icon (BW-03-C03), ScrollArea (BW-02-C05) | BW-09-C13 |
| **PropertiesSection** | 9 | Inspector section: the selected item's properties. None, nothing drawn. | `title?` (without one the facts stand without a heading), `rows: {label, value, copyValue?}[]`, `loading?` | default · loading | SectionHeader (BW-06-C06), PropertyRow (BW-09-C10), LoadingState (BW-07-C11) | BW-09-C14 |
| **ReceiptsSection** | 8 | Inspector section: receipts behind the selection, with missing receipts shown as gaps. None, nothing drawn. | `receipts: {id, type, missing?}[]`, `onOpen(receipt)`, `loading?: boolean`, `error?: string`, `onRetry?`, `title?` | default · error · loading | SectionHeader (BW-06-C06), ReceiptChip (BW-08-C03), Button (BW-07-C05), ErrorState (BW-07-C10), LoadingState (BW-07-C11) | BW-08-C04 |
| **BacklinksSection** | 9 | Inspector section: notes and entities linking to the selection. None, nothing drawn. | `links: {from, context}[]`, `onOpen(link)`, `loading?`, `title?` | default · loading | SectionHeader (BW-06-C06), ListRow (BW-07-C08), Button (BW-07-C05), LoadingState (BW-07-C11) | BW-09-C15 |
| **OutlineSection** | 9 | Inspector section: headings of the active Markdown tab. | `headings: {depth, text, id}[]`, `onJump(heading)` | default · empty | SectionHeader (BW-06-C06), ListRow (BW-07-C08) | BW-09-C16 |
| **ClaimsSection** | 9 | Inspector section listing claims about the selection, in three separate groups: Observed, Derived, Hypothesis. A tier with none, and a section with none, is not drawn. | `claims: Claim[]` (plain props), `onOpen(claim)`, `loading?`, `error?`, `onRetry?`, `title?` | default · loading · error | SectionHeader (BW-06-C06), EvidenceTag (BW-09-C04), ClaimRow (BW-09-C12), Button (BW-07-C05), ErrorState (BW-07-C10), LoadingState (BW-07-C11) | BW-09-C17 |
| **FilterPanel** | 6 | Generic filter stack: FilterGroups, Sliders and colour-group rules, with reset. | `groups`, `sliders`, `colorGroups?`, `onChange` | default · empty | FilterGroup (BW-06-C09), ColorGroupRow (BW-06-C10), SectionHeader (BW-06-C06) | BW-06-C12 |
| **ExplainSection** | 15 | Inspector section in Start mode: plain-language explanation of the selection's signals and the next suggested step. | `signals: string[]`, `next?: {label, onRun}` | default · empty · loading | SectionHeader (BW-06-C06), SignalExplainer (BW-15-C04), Button (BW-07-C05) | BW-15-C05 |
| **FlowSection** | 9 | The money of a wallet or a transaction: what came in and what went out as figures to compare, then with whom, the largest first. It draws no list it has nothing for. | `figures: {label, flow, total, detail, share}[]`, `lists: {title, parties}[]`, `onOpen(party)`, `onPoint?(party)` | default · hover · focus | SectionHeader (BW-06-C06), Amount (BW-09-C02), MiddleTruncate (BW-08-C01), Button (BW-07-C05) | BW-09-C28 |

## Viewers

One file type each, in `packages/viewers`. They may import ui, case-model, themes and icons.

| Name | M | Purpose | Props | States | Uses | Ticket |
|---|---|---|---|---|---|---|
| **CodeViewer** | 9 | CodeMirror 6 read-only (editable for notes later) with the token theme and folding. | `title`, `text`, `language?: CodeLanguage`, `readOnly?`, `bare?` (only the text, inside another pane), `untitled?` (under the header of another viewer), `place?: {line?}`, `onChange?`, `loading?`, `error?`, `onRetry?` | default · loading · empty · error | PaneHeader (BW-09-C06), Toolbar (BW-06-C07), LoadingState (BW-07-C11), ErrorState (BW-07-C10) | BW-09-C18 |
| **MarkdownViewer** | 9 | A note as a page to read (ADR-048): its Markdown drawn, its links live, claims with their tier, and the text of the file one button away. Text files take the same page. | `path`, `source`, `plain?` (a text file), `links?` (what names point at), `onOpen`, `place?: {line?}`, `loading?`, `error?`, `onRetry?` | default · loading · empty · error | PaneHeader (BW-09-C06), Toolbar (BW-06-C07), IconButton (BW-06-C02), CodeViewer parts (BW-09-C18) | BW-09-C19 |
| **JsonViewer** | 9 | CodeMirror JSON mode with folding, plus a "copy path" action. | `text` | default · loading · empty · error | CodeViewer parts (BW-09-C18), Toolbar (BW-06-C07) | BW-09-C20 |
| **CsvViewer** | 9 | A CSV or TSV file as a table: every value as the file has it, addresses by their ends, and what the case knows a click away. | `path`, `text`, `links?`, `onOpen`, `place?: {line?}`, `loading?`, `error?`, `onRetry?` | default · loading · empty · error | PaneHeader (BW-09-C06), DataTable (BW-09-C13), Address (BW-09-C01), CodeViewer parts (BW-09-C18) | BW-09-C21 |
| **ImageViewer** | 9 | A picture of the case, whole in the pane until it is asked for larger, and then scrolled. | `src: string|null`, `alt`, `loading?`, `error?`, `onRetry?` | default · loading · error | PaneHeader (BW-09-C06), Toolbar (BW-06-C07), IconButton (BW-06-C02), ScrollArea (BW-02-C05) | BW-09-C22 |
| **ReceiptViewer** | 9 | One transaction or observation receipt: fields, accounts and links to entities. | `receipt: Receipt|null`, `response?: string` (the file of its bytes), `entities?: {kind, id, label?}[]`, `onOpenEntity`, `onOpenFile`, `loading?`, `error?`, `onRetry?` | default · loading · empty · error | PropertyRow (BW-09-C10), EntityChip (BW-09-C11), ReceiptChip (BW-08-C03) | BW-09-C23 |
| **AgentCallViewer** | 10 | One agent or API call: request, response, timing, cost and result. | `call: AgentRun`, `onClose?` | default · loading · error | SubjectHeader (BW-09-C27), SectionHeader (BW-06-C06), Badge (BW-06-C01), PropertyRow (BW-09-C10), CodeViewer (BW-09-C18), Amount (BW-09-C02), Timestamp (BW-06-C04) | BW-10-C02 |
| **QueryResultViewer** | 11 | Result of a pivot, query or trace: DataTable plus a header with the query, counts, cost and 'save as query'. | `result: QueryResult` | default · loading · empty · error | DataTable (BW-09-C13), PaneHeader (BW-09-C06), Toolbar (BW-06-C07), Amount (BW-09-C02) | BW-11-C06 |
| **PdfViewer** | 9 | A PDF of the case in the browser's own reader, with its pages, search and zoom. No library. | `src: string|null`, `title`, `loading?`, `error?`, `onRetry?`, `supported?` | default · loading · error | PaneHeader (BW-09-C06), EmptyState (BW-07-C09), ErrorState (BW-07-C10), LoadingState (BW-07-C11) | BW-09-C29 |

## Viz parts and views

In `packages/viz`. Parts are small chart pieces; views are dock tabs that read the shared store.

| Name | M | Purpose | Props | States | Uses | Ticket |
|---|---|---|---|---|---|---|
| **VizTooltip** | 6 | The hover readout for every chart: same layout everywhere. | `rows: {label, value}[]`, `x`, `y` | default | – | BW-06-C13 |
| **GraphView** | 6 | Obsidian-style knowledge graph over the index: local (depth 1–3 around the selection) or global, with FilterPanel, colour groups and the shared camera. | reads the graph projection and selection store | default · loading · empty · error | FilterPanel (BW-06-C12), Legend (BW-06-C08), VizTooltip (BW-06-C13) | BW-06-C14 |
| **Scrubber** | 6 | Time cursor, play/pause and step for replay, bound to the shared time window. | `domain: [t0,t1]`, `value`, `playing`, `onChange` | default · hover · focus · active · disabled | IconButton (BW-06-C02), Timestamp (BW-06-C04) | BW-06-C15 |
| **OperationMap** | 6 | The case map on a 2D canvas: wallets in columns by the steps money took to reach them, funds and payer, signer and cosigner roles, crowds as capsules, with replay and the shared camera controls. | reads the operation projection and selection store | default · loading · empty · error | Toolbar (BW-06-C07), Legend (BW-06-C08), Scrubber (BW-06-C15) | BW-06-C16 |
| **VizAxis** | 6 | Axis ticks and labels styled from tokens (visx axis). | `scale`, `orientation`, `format?` | default | – | BW-06-C17 |
| **TimelineView** | 6 | Events on a time axis, with the replay's clock head. Brushing sets the shared time window; a click moves the shared clock. | reads the viz store | default · loading · empty · error | VizAxis (BW-06-C17), VizTooltip (BW-06-C13), FilterChip (BW-06-C11) | BW-06-C18 |
| **ProofView** | 6 | One hypothesis or claim as a tree: what the case gives for it and against it, the receipts under each, and every gap. With nothing picked, every hypothesis and claim, those with gaps first. | reads the proof projection and selection store | default · loading · empty · error | ScrollArea (BW-02-C05) | BW-06-C19 |
| **CampaignView** | 6 | Is it the same crew again? One row for each wallet that stands behind more than one launch, with a mark for each launch, first to last, and under them the open one's launches and the transfers behind the one picked. A likely service is set aside, never hidden, and the analyst can overrule it. | reads the crew projection and selection store | default · loading · empty · error | ScrollArea (BW-02-C05) | BW-06-C20 |
| **HeatmapView** | 17 | Activity by wallet × time bucket, or funder × cohort. | `rowsBy`, `bucket: 'hour'|'day'` | default · loading · empty · error | VizAxis (BW-06-C17), VizTooltip (BW-06-C13), Legend (BW-06-C08) | BW-17-C01 |
| **SankeyView** | 17 | Value flow from funders through hubs to exits, with totals reconciled exactly in base units (lamports or wei). | `unit`, `minFlow?` | default · loading · empty · error | VizTooltip (BW-06-C13), Legend (BW-06-C08) | BW-17-C02 |
| **WaterfallView** | 10 | One bar per agent or API call: start, duration, cost and result, with a totals row. | reads `agent-runs.jsonl` via the store | default · loading · empty · error | VizAxis (BW-06-C17), VizTooltip (BW-06-C13), Amount (BW-09-C02), Badge (BW-06-C01) | BW-10-C03 |

## Shell views

App-level views in `packages/shell/src/views`. Like viewers and viz views, each one is a dockview panel: it can be dragged, split, stacked, hidden to the ActivityBar, maximised or popped out.

| Name | M | Purpose | Props | States | Uses | Ticket |
|---|---|---|---|---|---|---|
| **Explorer** | 7 | The case's files as a tree, from the active CaseSource. | `source`, `error?`, `stateKey`, `shown?`, `onOpen(item, {pin})` | default · loading · empty · error | FileTree (BW-07-C20), EmptyState (BW-07-C09), ErrorState (BW-07-C10), LoadingState (BW-07-C11), BW-06-01 | BW-07-C23 |
| **Search** | 7 | Words, an address or an amount, found in the names and the text of every file of the open case, grouped by file, notes first. | `source`, `error?`, `stateKey`, `onOpen(item, {pin})`, `store?` | default · active · empty · error | SearchField (BW-07-C14), FileIcon (BW-07-C01), ScrollArea (BW-02-C05), EmptyState (BW-07-C09), ErrorState (BW-07-C10) | BW-07-C24 |
| **Inspector** | 9 | What the case says about the current selection: what it is, its money and who with, the claims about it by tier, where it is written. Nothing selected, no pane; a part with nothing to say is not drawn. | `index: CaseIndex|null`, `error?`, `headings?` (the note in front; without one there is no Outline), `onJump?`, `store?` (the shared selection) | default · loading | SubjectHeader (BW-09-C27), FlowSection (BW-09-C28), PropertiesSection (BW-09-C14), ClaimsSection (BW-09-C17), ReceiptsSection (BW-08-C04), BacklinksSection (BW-09-C15), OutlineSection (BW-09-C16) | BW-09-C24 |
| **Entities** | 9 | What the case has on the chain, a kind at a time: wallets with their job, tokens, programs and transactions, found by name, address or job; and the names its notes use that it has nothing for. | `index: CaseIndex|null`, `error?`, `stateKey`, `onOpenFile(file, line)`, `store?`, `memory?` | default · active · loading · empty · error | SearchField (BW-07-C14), ScrollArea (BW-02-C05), MiddleTruncate (BW-08-C01), EmptyState (BW-07-C09), ErrorState (BW-07-C10), LoadingState (BW-07-C11), BW-04-15 | BW-09-C25 |
| **Unresolved** | 9 | Folded into Entities: names that point at nothing are its kind Missing, there only while there are any. | none | default · empty | ListRow (BW-07-C08), Callout (BW-08-C02), BW-04-15 | BW-09-C26 |
| **Runs** | 10 | Agent runs grouped by tool and result, with totals. | none | default · loading · empty · error | ListRow (BW-07-C08), Badge (BW-06-C01), BW-10-01 | BW-10-C04 |
| **SavedQueries** | 11 | Saved queries and traces in the case, runnable with one click, with last-run time and cost. | none | default · empty · error | ListRow (BW-07-C08), TraceStep (BW-11-C03), BW-11-05, BW-11-06 | BW-11-C07 |
| **AnalystLog** | 11 | The analyst log, newest first, filterable by action and entity. | none | default · empty · loading | LogEntry (BW-11-C04), SearchField (BW-07-C14), BW-11-08 | BW-11-C08 |
| **Guide** | 15 | The guided walkthrough for the sample case or a first pass, step by step. | none | default · empty | GuideStep (BW-15-C03), QuickStart (BW-15-C02), BW-15-03 | BW-15-C06 |
| **Glossary** | 15 | Searchable glossary of terms, linked from every GlossaryTerm. | none | default · empty | SearchField (BW-07-C14), ListRow (BW-07-C08), BW-15-04 | BW-15-C07 |

## Chrome

The fixed frame in `packages/shell/src/chrome`: three bars and the Workspace (the one dockview instance). Built through concern tickets, not component tickets.

| Name | M | Purpose | Props | States | Uses | Ticket |
|---|---|---|---|---|---|---|
| **TitleBar** | 2 | Case name, the way to another case and to read a wallet where that can be done, and the way to the palette; the mode switch joins them (M13). On the desktop, the window is dragged by it and has its buttons there. | `title?`, `kbd`, `onFind`, `open?`, `read?`, `controls?` | default | Kbd (BW-07-C06), Icon (BW-03-C03), Surface (BW-02-C01), Text (BW-02-C02), SegmentedControl (BW-13-C01) | via concern tickets |
| **ActivityBar** | 2 | 48px rail listing every registered view: click brings it into use and a second click puts it away, a dot marks hidden views, drag a view out onto the Workspace. Bottom bar on mobile. | none | default | ActivityBarItem (BW-07-C13) | via concern tickets |
| **StatusBar** | 2 | 24px row of StatusBarItems: source, case clock, selection count, credit meter, theme, sync. | none | default | StatusBarItem (BW-03-C04), CostMeter (BW-11-C05) | via concern tickets |
| **Workspace** | 2 | The one dockview instance between the bars. Every view lives in its layout tree; the default arrangement is just its starting JSON. Uses dockview's default tab header until TabStrip and GroupActions land in M7. | none (reads layout state) | default · empty | – | via concern tickets |

## Modes

Layout presets in `packages/shell/src/modes`. Data (layout envelopes), not components, so they can't add chrome.

| Name | M | Purpose | Props | States | Uses | Ticket |
|---|---|---|---|---|---|---|
| **Investigate** | 13 | Map, timeline, Sankey and heatmap in the dock, Explorer in the sidebar, inspector on receipts. | preset envelope | default | – | via concern tickets |
| **Review** | 13 | A note beside its source, Entities in the sidebar, inspector on receipts and backlinks. | preset envelope | default | – | via concern tickets |
| **Publish** | 13 | Draft and preview. The inspector lists every claim with its receipt and flags unsupported ones. | preset envelope | default | – | via concern tickets |
| **AgentOps** | 13 | Waterfall plus a cost rollup, a Runs list in the sidebar, the inspector on the selected call. | preset envelope | default | – | via concern tickets |
| **Start** | 15 | QuickStart and Guide in the centre, Inspector with ExplainSection on the right. First-launch default. | preset envelope | default | – | via concern tickets |
