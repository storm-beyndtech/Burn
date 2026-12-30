# M09 · Inspector, claims and viewers

Code, Markdown, JSON, CSV and image viewers, the domain display atoms, DataTable, the Inspector and Entities views, wikilinks rendered from the index, claims with tiers kept separate, receipts with their verify status, and the Unresolved view.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

**Two parts ([ADR-040](../adr/ADR-040-the-path-to-m10.md)).** Part 1 ships before M10: BW-09-01, BW-09-02, BW-09-06 to BW-09-10, BW-09-C01, BW-09-C02, BW-09-C04, BW-09-C05, BW-09-C06, BW-09-C07, BW-09-C10, BW-09-C11, BW-09-C12, BW-09-C14, BW-09-C15, BW-09-C16, BW-09-C17, BW-09-C18, BW-09-C23, BW-09-C24, BW-09-C27 and BW-09-C28. Everything else is part 2 and ships after M10. BW-09-11, BW-09-C22 and BW-09-C29 come with the Explorer, so that the files it lists open. BW-09-04, BW-09-C19, BW-09-C13 and BW-09-C21 come next, so that notes and tables read as what they are. BW-09-C25 and BW-09-12 follow, and BW-09-C26 closes with them.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-09-01 · viewers package and Viewer interface

- **Goal:** `{canOpen, component, title, icon}` interface and registry wiring into openers.
- **Files touched:** `packages/viewers/src/{types,registry,index}.ts`, `packages/viewers/test/registry.test.ts`, `packages/viewers/{package.json,tsconfig.json,vitest.config.ts,README.md}`, `pnpm-lock.yaml`
- **Depends on:** BW-07-09 (ADR-040)
- **Acceptance:** Registering a viewer needs one file + one registry line. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** XS

### BW-09-02 · CodeMirror skin

- **Goal:** EditorView theme and highlight style built from tokens.
- **Files touched:** `packages/themes/src/skins/codemirror.ts`, `packages/themes/src/index.ts` (its export line), `packages/themes/package.json` for the CodeMirror packages (ADR-004)
- **Depends on:** BW-09-01
- **Acceptance:** Every value the skin draws with is one of our CSS variables, and every syntax token is used (tests beside CodeViewer, BW-09-C18, where CodeMirror may be imported); a theme switch recolours an open file with nothing remounted. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-09-03 · Shiki theme bridge

- **Goal:** Closed without being built. Code in a note takes the CodeMirror skin, so there is no second highlighter to match (ADR-048).
- **Files touched:** `packages/themes/src/syntax/shiki-theme.ts`
- **Depends on:** BW-09-02
- **Acceptance:** Same keyword colour in CodeViewer and a Markdown code block (pixel test). Plus the Definition of Done.
- **Out of scope:** Bundling every grammar (lazy-load per language)
- **Estimate:** S

BW-09-04, BW-09-C13, BW-09-C19 and BW-09-C21 as they stand now come from Storm on 2026-12-27: opening a note should not look like engineering. BW-09-03, BW-09-05 and BW-09-C09 close with them.

### BW-09-04 · Links in files

- **Goal:** What a file names opens. A `[[link]]`, an address, a signature, the id of a record or the path of a file goes where the graph says it goes: a note opens beside the map, anything else is picked, so the map, the graph and the Inspector show it. case-model exports the rule its index resolves names with, so there is no second one.
- **Files touched:** `packages/case-model/src/graph/index.ts`, `packages/case-model/test/**`, `packages/viewers/src/{links.ts,types.ts}`, `apps/web/src/views.tsx`, `apps/web/e2e/**`
- **Depends on:** BW-04-12, BW-07-26
- **Acceptance:** A name opens what the index resolved it to (test); one that nothing has is drawn as missing, and not before the case is read (test); an ordinary word that is also the name of a note is not taken for a link outside `[[ ]]` (test); in the app a click on a wallet in a note picks it, and one on a note opens it (e2e). Plus the Definition of Done.
- **Out of scope:** Link autocompletion; editing (M11)
- **Estimate:** S

### BW-09-05 · Claims in notes

- **Goal:** Folded into MarkdownViewer (BW-09-C19). The extractor has read claims since BW-04-11, and the note view draws them from the same parser, with the tier and the confidence in words and a claim without a receipt saying so.
- **Files touched:** none of its own
- **Depends on:** BW-04-11, MarkdownViewer (BW-09-C19)
- **Acceptance:** Claims render with tier gutter marks; a claim with no receipt renders the missing style; golden tests. Plus the Definition of Done.
- **Out of scope:** Claim editing UI
- **Estimate:** S

### BW-09-06 · Tier separation test

- **Goal:** Every place that lists claims or receipts groups them as Observed, Derived, Hypothesis in that order and never mixes them in one list.
- **Files touched:** `apps/web/e2e/tiers.spec.ts`
- **Depends on:** ClaimsSection (BW-09-C17), ReceiptsSection (BW-08-C04)
- **Acceptance:** Test fails if any list mixes tiers. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** XS

### BW-09-07 · The Inspector in the workspace

- **Goal:** The Inspector takes its slot in the default arrangement, on the open case and the shared selection. Until now the slot held a placeholder, and nothing in the plan replaced it.
- **Files touched:** `apps/web/src/{views.tsx,App.test.tsx}`, `apps/web/e2e/{views,mobile}.spec.ts`, `apps/web/e2e/{frame,theme-picker}.spec.ts-snapshots/**` (the frame shows the Inspector)
- **Depends on:** BW-09-C24, BW-06-19
- **Acceptance:** A wallet picked on the map, and evidence picked in the proof, show in the Inspector (e2e); a claim pressed in the Inspector is selected in the graph (e2e); Explorer keeps its placeholder (test). Plus the Definition of Done.
- **Out of scope:** Opening a receipt or a note in a tab (part 2); popout windows (BW-07-08)
- **Estimate:** XS

BW-09-08, BW-09-09, BW-09-C27 and BW-09-C28 come from Storm's review of the Inspector on 2026-12-24: it was cluttered, its order and its colours were weak, placeholders took room, and it stood empty. The bar is to be far better than the replay. They were built on top of M10, so BW-09-09 also sets the agents side by side in their tab.

### BW-09-08 · Hue is money, light is proof

- **Goal:** The dark theme and the small parts give a pane one clear order: a name, a figure, then what is quiet. Green, coral and purple stay with money and jobs, as on the map. How a thing is known is told by light and by line: observed is brightest and solid, derived is sand and dashed, a hypothesis is amber and dotted. Nothing supporting is blue.
- **Files touched:** `packages/tokens/src/{color.ts,size.ts}`, `packages/tokens/test/**`, `packages/themes/src/themes/burn-dark.json`, `packages/themes/test/**`, `packages/ui/src/atoms/{Amount,EvidenceTag}/**`, `packages/ui/src/molecules/{CopyableValue,ListRow,PropertyRow,SectionHeader}/**`, `packages/ui/src/atoms/IconButton/IconButton.stories.tsx` (its picture waits for the tooltip), `apps/workshop/__vis__/**`
- **Depends on:** BW-09-C02, BW-09-C04, BW-09-C07, BW-09-C10
- **Acceptance:** Every contrast pair of the generator passes in the three themes (test); a brief amount is cut, never rounded, and its title has all of it (test); every value is a token. Plus the Definition of Done.
- **Out of scope:** The Rugburn themes, which mirror the replay
- **Estimate:** S

### BW-09-09 · The pane is there while something is selected

- **Goal:** The Inspector is redone against the drawer of the replay, and opens only with a selection. It leads with the name and the job, then the money and who with, then what the case claims by tier, then where it is written. It never shows an empty part. The placeholders for Explorer, Search, Entities and the sample note leave the workspace until they are built, and so does the room they took.
- **Files touched:** `packages/shell/src/views/Inspector/**`, `packages/ui/src/molecules/ClaimRow/**`, `packages/ui/src/organisms/{BacklinksSection,ClaimsSection,PropertiesSection,ReceiptsSection}/**`, `packages/viz/src/index.ts` (the jobs of the map), `packages/shell/src/Frame.tsx`, `packages/shell/src/chrome/Workspace/**`, `packages/shell/src/layout/default-arrangement.ts`, `packages/shell/test/views-registry.test.ts`, `apps/web/src/{App.tsx,App.test.tsx,views.tsx,views.module.css}`, `apps/web/e2e/*.spec.ts`, `apps/web/e2e/{frame,theme-picker}.spec.ts-snapshots/**`, `apps/workshop/__vis__/**`
- **Depends on:** BW-09-08, BW-09-C27, BW-09-C28, BW-09-07
- **Acceptance:** With nothing selected there is no right side, and Ctrl+Alt+B opens none (e2e); a selection opens it beside the views and closing gives all the room back (e2e); on a phone it joins as a tab without leaving the view (e2e); totals are exact, one asset is never added to another, and a transfer two files disagree on or with no signature is left out and counted in words (tests); pointing at a party lights it in the other views (test); no placeholder is on screen (test, e2e). Plus the Definition of Done.
- **Out of scope:** Dragging or popping out the pane (BW-07-08); Explorer, Search and Entities themselves (part 2)
- **Estimate:** L

### BW-09-10 · Tiers and long words at a glance

- **Goal:** The pane passed, but its tiers and its long text did not read well. A box, a line down the side and an indent took each tier off the edge everything else stands on; every claim said again that it had no receipt; a bare word stood for how sure it is; and a mention took two lines to say where. Now all of it shares one edge, and says a thing once.
- **Files touched:** `packages/ui/src/atoms/{Confidence,EvidenceTag}/**`, `packages/ui/src/molecules/{ClaimRow,EntityChip,SubjectHeader}/**`, `packages/ui/src/organisms/{BacklinksSection,ClaimsSection}/**`, `packages/shell/src/views/Inspector/**`, `apps/web/e2e/**`, `apps/workshop/__vis__/**`
- **Depends on:** BW-09-09
- **Acceptance:** A tier is a diamond, full, half full or empty, with its word, and the word is read out where only the mark shows (test); a tier of several claims with no receipt says so once, and a mixed tier on each that lacks one (test); a stated word reads as high confidence (test); a long claim is cut at three lines in a list and whole when opened (story); a mention is one row that ends in its line, and its title says how it is mentioned (test). Plus the Definition of Done.
- **Out of scope:** The Rugburn light theme, whose observed is green as in the replay
- **Estimate:** S

### BW-09-11 · Compressed files open

- **Goal:** Raw reads are often kept as `.jsonl.gz`, and none of them opened. A `.gz` now opens as the file inside it, unpacked in the page, with the colours of what it is. The file of the case is never changed.
- **Files touched:** `packages/viewers/src/{gunzip.ts,useFile.ts}`, `packages/viewers/src/CodeViewer/**`, `packages/viewers/test/**`
- **Depends on:** BW-09-C18, BW-09-01
- **Acceptance:** What shows is every byte of the file inside (test); one that is cut short, isn't gzip, isn't text or holds several files says so, and shows nothing else (tests); one that unpacks to more than 256 MB stops there, and says so; `.jsonl` and `.canvas` have the colours and folds of JSON (test). Plus the Definition of Done.
- **Out of scope:** The files inside a `.tar.gz`; other kinds of archive
- **Estimate:** S

### BW-09-12 · Entities in the workspace

- **Goal:** Entities takes its place at the left, with the files and the search: one at a time, and in the bar until it is asked for. Its icon is ours, a wallet shut by its clasp.
- **Files touched:** `packages/shell/src/layout/default-arrangement.ts`, `packages/shell/src/chrome/{ActivityBar,Workspace}/index.tsx`, `packages/shell/test/views-registry.test.ts`, `packages/icons/src/sets/burn.ts`, `packages/icons/test/**`, `packages/ui/src/molecules/ActivityBarItem/ActivityBarItem.module.css` (the clasp closes as the view comes into use), `apps/web/src/views.tsx`, `apps/web/e2e/{entities,workspace}.spec.ts`, `apps/web/e2e/{frame,theme-picker}.spec.ts-snapshots/**`
- **Depends on:** Entities (BW-09-C25), BW-07-34
- **Acceptance:** A wallet found by its job and picked in the list is picked in the map and shown in the Inspector (e2e); a missing name opens its file at the line (e2e); the dot in the bar never marks it as put away (test). Plus the Definition of Done.
- **Out of scope:** Keys of its own; the palette shows it by name
- **Estimate:** S

### BW-09-13 · Totals of amounts written as read

- **Goal:** Some sources give the figure a reader sees (`12.5 ETH`) and not base units. The Inspector added up only those written with the same number of decimals, so its total could be far too low. Every figure of one asset given so now adds up exactly, however it was written. The same goes for the bars of money in and out, the order of who paid most, and the timeline's bars.
- **Files touched:** `packages/case-model/src/schema/chain.ts`, `packages/shell/src/views/Inspector/{Inspector.tsx,money.ts,money.test.ts}`, `packages/viz/src/views/TimelineView/{TimelineView.tsx,lanes.ts,lanes.test.ts}`
- **Depends on:** BW-09-07, BW-12-04
- **Acceptance:** Figures with one, two and no decimals add up to the exact total, as one asset; the largest payer comes first by what it paid; a figure given as read never adds to one in base units; no floating point in a total that is shown. Plus the Definition of Done.
- **Out of scope:** The operation projection's own totals, which nothing shows yet
- **Estimate:** S

### BW-09-14 · Code reads as code

- **Goal:** A case's own tools and queries open with the colours of their language (ADR-056): Python, JavaScript, TypeScript, SQL, shell, PowerShell, HTML, CSS, YAML, TOML and Rust, beside JSON. Python, JavaScript and TypeScript fold too. Code blocks in notes take the same colours.
- **Files touched:** `packages/viewers/src/CodeViewer/**`, `packages/viewers/src/MarkdownViewer/**`, `packages/viewers/package.json`
- **Depends on:** BW-09-C18, BW-09-C19
- **Acceptance:** Every language is coloured by the skin and its text is unchanged; a file with an unknown ending is plain text; a note's code block is coloured by the name it gives; what loads at the start of the app does not grow. Plus the Definition of Done.
- **Out of scope:** Editing files, autocomplete and lint (M11)
- **Estimate:** S

BW-09-15 and BW-09-16 come from Storm on 2026-12-30: the tabs in the entities pane look off, and so does the border round the centre, which the left pane half hides.

### BW-09-15 · Entities under headings

- **Goal:** The kinds in the Entities pane were a row of glyphs with numbers that said little. They become headings with their count, one under another, and the open one has its list under it.
- **Files touched:** `packages/shell/src/views/Entities/**`, `apps/web/e2e/entities.spec.ts`, `apps/workshop/__vis__/**`
- **Depends on:** BW-09-C25
- **Acceptance:** Every kind the case has is a heading with its name and count, and says whether it is open; one is open at a time, and the open one closes; words that only another kind has open that kind, and the chosen one comes back when they go; every heading stays in sight while the list scrolls (tests and pictures). Plus the Definition of Done.
- **Out of scope:** What is listed, and its order
- **Estimate:** XS

### BW-09-16 · No border round a file for a click

- **Goal:** A click into a note or a code file drew a border round the whole pane, and the line between two panes hid its left side. The border shows only for the keyboard, as every other does, and it is drawn whole.
- **Files touched:** `packages/themes/src/skins/codemirror.ts`, `apps/web/e2e/explorer.spec.ts`
- **Depends on:** BW-09-C18, BW-09-C19
- **Acceptance:** A click into a file draws no border; reached by Tab, the border shows, inside the line between the panes (browser test). Plus the Definition of Done.
- **Out of scope:** The colours of the ring
- **Estimate:** XS

## Component tickets

### BW-09-C01 · Address (molecule)

- **Goal:** An on-chain address or signature: Mono plus MiddleTruncate. Display only.
- **Files touched:** `packages/ui/src/molecules/Address/{Address.tsx,Address.module.css,Address.test.tsx,Address.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Mono (BW-02-C03), MiddleTruncate (BW-08-C01), Tooltip (BW-03-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, empty plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C02 · Amount (atom)

- **Goal:** A number with its unit: fixed decimals per unit, tabular digits, sign tone. Takes a bigint in the base unit of its asset (lamports for SOL, wei for ETH on Base) and the decimals of that asset.
- **Files touched:** `packages/ui/src/atoms/Amount/{Amount.tsx,Amount.module.css,Amount.test.tsx,Amount.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C03 · Link (atom)

- **Goal:** An internal or external link. External links get an icon and open in a new tab.
- **Files touched:** `packages/ui/src/atoms/Link/{Link.tsx,Link.module.css,Link.test.tsx,Link.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C04 · EvidenceTag (atom)

- **Goal:** Marks a claim as observed, derived or hypothesis, with a mark that is full, half full or empty, and its word, so it's never colour-only.
- **Files touched:** `packages/ui/src/atoms/EvidenceTag/{EvidenceTag.tsx,EvidenceTag.module.css,EvidenceTag.test.tsx,EvidenceTag.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C05 · Confidence (atom)

- **Goal:** Confidence 0–1 shown as a two-digit number plus a 4-step bar. Never colour alone.
- **Files touched:** `packages/ui/src/atoms/Confidence/{Confidence.tsx,Confidence.module.css,Confidence.test.tsx,Confidence.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table), `packages/ui/src/molecules/ClaimRow/{ClaimRow.tsx,README.md}` and `packages/ui/src/organisms/ClaimsSection/ClaimsSection.tsx` to pass on a confidence the case gives as a word (ADR-031)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C06 · PaneHeader (molecule)

- **Goal:** The header inside a dock pane: title and a toolbar slot.
- **Files touched:** `packages/ui/src/molecules/PaneHeader/{PaneHeader.tsx,PaneHeader.module.css,PaneHeader.test.tsx,PaneHeader.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Text (BW-02-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C07 · CopyableValue (molecule)

- **Goal:** A value plus a copy button with an inline "Copied" confirmation for `--feedback-duration` (1200ms). The button shows with the pointer or the keyboard. `CopyButton` is the button alone.
- **Files touched:** `packages/ui/src/molecules/CopyableValue/{CopyableValue.tsx,CopyableValue.module.css,CopyableValue.test.tsx,CopyableValue.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** IconButton (BW-06-C02), Mono (BW-02-C03); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C08 · Toast (molecule)

- **Goal:** A transient message (our skin over sonner). One line, with an optional action.
- **Files touched:** `packages/ui/src/molecules/Toast/{Toast.tsx,Toast.module.css,Toast.test.tsx,Toast.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Text (BW-02-C02), Button (BW-07-C05); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C09 · TableHeaderCell (molecule)

- **Goal:** Folded into DataTable (BW-09-C13), the only thing that would use it. Dragging a column wider waits until a table needs it.
- **Files touched:** none of its own
- **Depends on:** Text (BW-02-C02), Icon (BW-03-C03); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C10 · PropertyRow (molecule)

- **Goal:** A `label : value` pair in the inspector. The value slot takes any atom.
- **Files touched:** `packages/ui/src/molecules/PropertyRow/{PropertyRow.tsx,PropertyRow.module.css,PropertyRow.test.tsx,PropertyRow.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Text (BW-02-C02), CopyableValue (BW-09-C07); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, empty plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C11 · EntityChip (molecule)

- **Goal:** A clickable entity (wallet, token, tx, program) that opens it in a tab.
- **Files touched:** `packages/ui/src/molecules/EntityChip/{EntityChip.tsx,EntityChip.module.css,EntityChip.test.tsx,EntityChip.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Address (BW-09-C01), EvidenceTag (BW-09-C04); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C12 · ClaimRow (molecule)

- **Goal:** One claim, whole and pressable: its words, then one quiet line with its name, how sure it is and how many receipts it has. A missing one is counted in red.
- **Files touched:** `packages/ui/src/molecules/ClaimRow/{ClaimRow.tsx,ClaimRow.module.css,ClaimRow.test.tsx,ClaimRow.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Confidence (BW-09-C05), Mono (BW-02-C03), Text (BW-02-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C13 · DataTable (organism)

- **Goal:** Rows and columns, of which only those in view are drawn, on our own code (ADR-049). The header stays, a column sorts up, down and back to the order of the file, and numbers line up at the end.
- **Files touched:** `packages/ui/src/organisms/DataTable/**`, `packages/ui/src/organisms/index.ts` (its export line)
- **Depends on:** Icon (BW-03-C03), ScrollArea (BW-02-C05); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Ten thousand rows draw fewer than eighty (test); a row keeps its line number when sorted (test); it goes to the row asked for and marks it (test); stories for default, hover, focus and all states; a11y addon reports zero violations; stylelint and boundary lint clean; every sort can be done from the keyboard. Plus the Definition of Done.
- **Out of scope:** Loading, empty and error, which the viewer shows; dragging columns; filters
- **Estimate:** L

### BW-09-C14 · PropertiesSection (organism)

- **Goal:** Inspector section: the selected item's properties. None, nothing drawn.
- **Files touched:** `packages/ui/src/organisms/PropertiesSection/{PropertiesSection.tsx,PropertiesSection.module.css,PropertiesSection.test.tsx,PropertiesSection.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** SectionHeader (BW-06-C06), PropertyRow (BW-09-C10), LoadingState (BW-07-C11); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C15 · BacklinksSection (organism)

- **Goal:** Inspector section: notes and entities linking to the selection. None, nothing drawn.
- **Files touched:** `packages/ui/src/organisms/BacklinksSection/{BacklinksSection.tsx,BacklinksSection.module.css,BacklinksSection.test.tsx,BacklinksSection.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** SectionHeader (BW-06-C06), ListRow (BW-07-C08), Button (BW-07-C05), LoadingState (BW-07-C11); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C16 · OutlineSection (organism)

- **Goal:** Inspector section: headings of the active Markdown tab.
- **Files touched:** `packages/ui/src/organisms/OutlineSection/{OutlineSection.tsx,OutlineSection.module.css,OutlineSection.test.tsx,OutlineSection.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** SectionHeader (BW-06-C06), ListRow (BW-07-C08); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C17 · ClaimsSection (organism)

- **Goal:** Inspector section listing claims about the selection, in three separate groups: Observed, Derived, Hypothesis. A tier with none, and a section with none, is not drawn.
- **Files touched:** `packages/ui/src/organisms/ClaimsSection/{ClaimsSection.tsx,ClaimsSection.module.css,ClaimsSection.test.tsx,ClaimsSection.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** SectionHeader (BW-06-C06), EvidenceTag (BW-09-C04), ClaimRow (BW-09-C12), Button (BW-07-C05), ErrorState (BW-07-C10), LoadingState (BW-07-C11); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C18 · CodeViewer (viewer)

- **Goal:** CodeMirror 6 read-only (editable for notes later) with the token theme and folding.
- **Files touched:** `packages/viewers/src/CodeViewer/{CodeViewer.tsx,CodeViewer.module.css,CodeViewer.test.tsx,CodeViewer.stories.tsx,index.ts,README.md}`, export line in `packages/viewers/src/index.ts`, `packages/viewers/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table), `packages/viewers/src/useFile.ts` and `packages/viewers/src/ReceiptViewer/ReceiptViewer.tsx` (a tab's file, read the same way by both), `packages/viewers/src/registry.ts` for its line, `packages/viewers/test/registry.test.ts` and `packages/viewers/README.md`
- **Depends on:** PaneHeader (BW-09-C06), Toolbar (BW-06-C07), LoadingState (BW-07-C11), ErrorState (BW-07-C10); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** M

### BW-09-C19 · MarkdownViewer (viewer)

- **Goal:** A note reads as a note (ADR-048). Its Markdown is drawn on the CodeMirror page it will later be edited on: headings, lists, tables, quotes, code, properties and claims, in a column that can be read. Nothing in it is run or fetched. The text of the file, with its line numbers, is one button away. A `.txt` takes the same page as it is.
- **Files touched:** `packages/viewers/src/MarkdownViewer/**`, `packages/viewers/src/CodeViewer/**` (its text without a header), `packages/viewers/src/{index.ts,registry.ts,useFile.ts}`, `packages/viewers/test/**`, `packages/viewers/package.json` and `pnpm-lock.yaml` (`@lezer/markdown`), `packages/themes/src/skins/codemirror.ts` and `packages/themes/src/index.ts` (the look of a note), `packages/tokens/src/size.ts` (`--prose-width`), `packages/tokens/test/**`, `packages/icons/src/{names.ts,sets/lucide.ts}` (its glyph), `packages/config/depcruise.cjs`
- **Depends on:** BW-09-C18, BW-09-04
- **Acceptance:** Every character of the file stays in the page (test); marks are hidden and brackets that are not a link stay (test); a table keeps its empty cells (test); a break someone meant stays and a paragraph wrapped by an editor flows (test); a claim says its tier in words, and that it has no receipt (test); a link with another scheme is text, and a picture on the web is not fetched (test); it opens at a line in the text, a table or the properties (test); stories for default, loading, empty and error; a11y addon reports zero violations. Plus the Definition of Done.
- **Out of scope:** Editing, and saving to the case (M11); pictures drawn inside a note; colours for code that is not JSON
- **Estimate:** M

### BW-09-C20 · JsonViewer (viewer)

- **Goal:** CodeMirror JSON mode with folding, plus a "copy path" action.
- **Files touched:** `packages/viewers/src/JsonViewer/{JsonViewer.tsx,JsonViewer.module.css,JsonViewer.test.tsx,JsonViewer.stories.tsx,index.ts,README.md}`, export line in `packages/viewers/src/index.ts`, `packages/viewers/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** CodeViewer parts (BW-09-C18), Toolbar (BW-06-C07); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C21 · CsvViewer (viewer)

- **Goal:** A CSV or TSV file as a table: every value as the file has it, addresses and signatures by their ends, numbers lined up, and what the case knows a click away. A file that is not a table after all shows as text, and says why.
- **Files touched:** `packages/viewers/src/CsvViewer/**`, `packages/viewers/src/{index.ts,registry.ts}`, `packages/viewers/test/**`
- **Depends on:** BW-09-C13, BW-09-C01, BW-09-C18, BW-09-04
- **Acceptance:** Quoted values may hold the separator, a quote and line breaks (test); each row has the line it starts on (test); numbers too long for a float sort by value (test); it opens at a line, marked (test); a quote left open is said, over the text (test); stories for default, loading, empty and error; a11y addon reports zero violations. Plus the Definition of Done.
- **Out of scope:** Totals, filters and changing the file
- **Estimate:** S

### BW-09-C22 · ImageViewer (viewer)

- **Goal:** A picture of the case, whole in the pane until it is asked for larger, and then scrolled.
- **Files touched:** `packages/viewers/src/ImageViewer/{ImageViewer.tsx,ImageViewer.module.css,ImageViewer.test.tsx,ImageViewer.stories.tsx,index.ts,README.md}`, export line in `packages/viewers/src/index.ts`, `packages/viewers/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table), `packages/viewers/src/useObjectUrl.ts` (a file the browser draws, from memory), `packages/viewers/src/{index.ts,registry.ts}`, `packages/viewers/test/**`
- **Depends on:** PaneHeader (BW-09-C06), Toolbar (BW-06-C07), IconButton (BW-06-C02), ScrollArea (BW-02-C05); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C23 · ReceiptViewer (viewer)

- **Goal:** One transaction or observation receipt: fields, accounts and links to entities.
- **Files touched:** `packages/viewers/src/ReceiptViewer/{ReceiptViewer.tsx,ReceiptViewer.module.css,ReceiptViewer.test.tsx,ReceiptViewer.stories.tsx,index.ts,README.md}`, export line in `packages/viewers/src/index.ts`, `packages/viewers/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table), `packages/viewers/src/registry.ts` for its line, and `packages/viewers/test/registry.test.ts`
- **Depends on:** PropertyRow (BW-09-C10), EntityChip (BW-09-C11), ReceiptChip (BW-08-C03); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C24 · Inspector (view)

- **Goal:** What the case says about the current selection: what it is, its money and who with, the claims about it by tier, where it is written. Nothing selected, no pane; a part with nothing to say is not drawn.
- **Files touched:** `packages/shell/src/views/Inspector/{Inspector.tsx,Inspector.module.css,Inspector.test.tsx,Inspector.stories.tsx,index.ts,README.md}`, export line in `packages/shell/src/views/index.ts`, `packages/shell/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table), `packages/shell/src/views/Inspector/inspect.ts` (what it reads from the index), `packages/shell/src/index.ts` (its export line), `packages/viz/src/index.ts` (how the views write a day with no time), and `packages/shell/package.json` for the workspace packages it reads and its stories and tests use
- **Depends on:** SubjectHeader (BW-09-C27), FlowSection (BW-09-C28), PropertiesSection (BW-09-C14), ClaimsSection (BW-09-C17), ReceiptsSection (BW-08-C04), BacklinksSection (BW-09-C15), OutlineSection (BW-09-C16); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; Selecting in Explorer, a tab, a link, GraphView or the map updates it; works inside a popout window. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C25 · Entities (view)

- **Goal:** What the case has on the chain, a kind at a time: wallets with their job, tokens, programs and transactions, found by name, address or job; and the names its notes use that it has nothing for.
- **Files touched:** `packages/shell/src/views/Entities/{Entities.tsx,Entities.module.css,Entities.test.tsx,Entities.stories.tsx,index.ts,README.md}`, export line in `packages/shell/src/views/index.ts`, `packages/shell/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table), `packages/shell/src/views/Entities/{Rows.tsx,Missing.tsx,list.ts}` (the rows, the missing names, and what the index has), `packages/shell/src/jobs.ts` and `packages/shell/src/views/Inspector/inspect.ts` (each wallet's job, shared with the Inspector)
- **Depends on:** SearchField (BW-07-C14), ScrollArea (BW-02-C05), MiddleTruncate (BW-08-C01), EmptyState (BW-07-C09), ErrorState (BW-07-C10), LoadingState (BW-07-C11), BW-04-15; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, active, loading, empty, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring; Only the rows in view are drawn, whatever the size of the case; picking writes the shared selection, and what another view picks shows here; a kind the case has none of is not drawn; a missing name opens where it is written and goes once the case has it. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C26 · Unresolved (view)

- **Goal:** Folded into Entities (BW-09-C25). Most cases have no name that points at nothing, so a view of its own would stand empty. A claim's citation of an observation the case lacks is another gap (BW-04-15), and stays with the claim.
- **Files touched:** none of its own
- **Depends on:** ListRow (BW-07-C08), Callout (BW-08-C02), BW-04-15; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; Creating a missing note removes its entry live. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C27 · SubjectHeader (molecule)

- **Goal:** What a pane is about: its kind, one large name, a line of marks and a line of why, with copy and close.
- **Files touched:** `packages/ui/src/molecules/SubjectHeader/{SubjectHeader.tsx,SubjectHeader.module.css,SubjectHeader.test.tsx,SubjectHeader.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table), `apps/workshop/__vis__/**`
- **Depends on:** IconButton (BW-06-C02), CopyableValue (BW-09-C07), Text (BW-02-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C28 · FlowSection (organism)

- **Goal:** The money of a wallet or a transaction: what came in and what went out as figures to compare, then with whom, the largest first. It draws no list it has nothing for.
- **Files touched:** `packages/ui/src/organisms/FlowSection/{FlowSection.tsx,FlowSection.module.css,FlowSection.test.tsx,FlowSection.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table), `packages/ui/src/organisms/{useCapped.ts,useCapped.test.ts}` (the first few of a long list, and more when asked), `apps/workshop/__vis__/**`
- **Depends on:** SectionHeader (BW-06-C06), Amount (BW-09-C02), MiddleTruncate (BW-08-C01), Button (BW-07-C05); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C29 · PdfViewer (viewer)

- **Goal:** A PDF of the case in the browser's own reader, with its pages, search and zoom. No library.
- **Files touched:** `packages/viewers/src/PdfViewer/{PdfViewer.tsx,PdfViewer.module.css,PdfViewer.test.tsx,PdfViewer.stories.tsx,index.ts,README.md}`, export line in `packages/viewers/src/index.ts`, `packages/viewers/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table), `packages/viewers/src/{index.ts,registry.ts}`, `packages/viewers/test/**`
- **Depends on:** PaneHeader (BW-09-C06), EmptyState (BW-07-C09), ErrorState (BW-07-C10), LoadingState (BW-07-C11); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; Bytes that are not a PDF never open, whatever the name says (test). Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S
