# M07 · Commands, Explorer and fluid layout

File icons and the Explorer, the command registry, keybindings, context keys, Ctrl/Cmd-K and Ctrl/Cmd-P, the Search view, and the fluid layout: every view draggable, splittable, stackable, collapsible to the activity bar, maximisable, floatable and poppable, with a layout envelope per case and mode and a command for every layout action.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

**Two parts ([ADR-040](../adr/ADR-040-the-path-to-m10.md)).** Part 1 ships before M10: BW-07-04, BW-07-09, BW-07-C04, BW-07-C05, BW-07-C08, BW-07-C09, BW-07-C10 and BW-07-C11. Everything else is part 2 and ships after M10, the Explorer first: BW-07-C01, BW-07-C07, BW-07-C20, BW-07-03, BW-07-C23, BW-07-24, BW-07-01 and BW-07-25. The layout comes next: BW-07-C13, BW-07-05, BW-07-14 to BW-07-18, BW-07-13, BW-07-12 and BW-07-20, with BW-07-26 to BW-07-33. Finding things follows: BW-07-C06, BW-07-C14, BW-07-C15, BW-07-C21, BW-07-C24, BW-07-06, BW-07-07, BW-07-10, BW-07-34, BW-07-08 and BW-07-19.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-07-01 · File icons from Seti

- **Goal:** A file has the glyph and the colour it has in VS Code and Cursor: 25 glyphs of Seti, for the kinds of file a case holds. The colours are tokens, so each theme sets its own and one an analyst makes can too. It takes the place of the Material subset, on the terms of ADR-047.
- **Files touched:** `packages/icons/src/file-icons/{seti.ts,resolve.ts}`, `packages/icons/src/{index.ts,names.ts,sets/lucide.ts}` (the grey glyphs go), `packages/icons/test/**`, `packages/tokens/src/color.ts`, `packages/tokens/test/**`, `packages/themes/src/themes/*.json`, `packages/ui/src/atoms/FileIcon/**`, `NOTICE.md`
- **Depends on:** BW-03-08, BW-07-C01
- **Acceptance:** Each kind of file in the list of the ADR has its glyph and its colour, by the ending of its name, and any other the plain file (tests); every colour is a token, and passes 3:1 on the pane in the three themes (test); a receipt keeps the receipt of Burn; NOTICE has the notice of Seti, and docs/intake says where the shapes come from. Plus the Definition of Done.
- **Out of scope:** Icons for folders: the chevron says it is one, as in both editors; the full Seti set; tabs (BW-07-C14)
- **Estimate:** S

### BW-07-02 · File-icon theme setting

- **Goal:** Setting `fileIconTheme` with a palette-free toggle in settings state. Closed on 2026-12-27, when ADR-047 was accepted: there is one set, and a theme sets its colours.
- **Files touched:** `packages/icons/src/file-icons/theme.ts`
- **Depends on:** BW-07-01
- **Acceptance:** Switching re-renders tree icons without reload. Plus the Definition of Done.
- **Out of scope:** Burn file icons
- **Estimate:** XS

### BW-07-03 · Tree keyboard parity tests

- **Goal:** Arrows, Home/End, Page Up/Down, Enter, Space and type-ahead, like VS Code.
- **Files touched:** `packages/ui/src/organisms/FileTree/FileTree.keyboard.test.tsx`
- **Depends on:** FileTree (BW-07-C20)
- **Acceptance:** All listed keys pass; focus never lost on collapse. Plus the Definition of Done.
- **Out of scope:** Rename, drag-and-drop, and picking several files with Shift: nothing takes several yet
- **Estimate:** S

### BW-07-04 · Command registry

- **Goal:** `{id, title, category, icon?, when?, run}`; menus, palette and keybindings read it.
- **Files touched:** `packages/shell/src/registries/commands.ts`, `packages/shell/src/index.ts`, `packages/shell/test/commands-registry.test.ts`
- **Depends on:** M6
- **Acceptance:** Duplicate id throws in dev; unit tests. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-07-05 · Keybinding service

- **Goal:** `defaults.json` binds keys to commands, with `Mod` for Ctrl or Cmd. A key two commands ask for is a conflict, and a test fails on it.
- **Files touched:** `packages/shell/src/keybindings/*`, `packages/shell/test/layout-commands.test.ts`, `packages/shell/src/index.ts` (its export line)
- **Depends on:** BW-07-04
- **Acceptance:** The conflict test fails on a key given twice; a command that is hidden or disabled does nothing on its key (test); keys typed into a text field stay there unless they hold Ctrl or Cmd (test); Ctrl+B and the rest move here from M2. Plus the Definition of Done.
- **Out of scope:** User keybinding editor
- **Estimate:** S

### BW-07-06 · Context keys

- **Goal:** A command says when it applies, in a few plain terms about the workspace: what is in front, whether there is something to undo, whether it is a phone. One that does not apply is not in the palette, and its keys are left to whatever else uses them.
- **Files touched:** `packages/shell/src/context-keys.ts`, `packages/shell/src/registries/commands.ts`, `packages/shell/src/keybindings/index.ts`, `packages/shell/test/context-keys.test.ts`
- **Depends on:** BW-07-04
- **Acceptance:** Commands hide and disable correctly in tests; a clause that cannot be read throws, wherever in it the mistake is (test). Plus the Definition of Done.
- **Out of scope:** Full VS Code when-grammar
- **Estimate:** S

### BW-07-07 · The finder

- **Goal:** What the palette finds. Ctrl+P: the files of the case by a few letters of their name, then of their path, with a few commands after them. Ctrl+K: every command, by its name. What was used last comes first (fuzzysort).
- **Files touched:** `packages/shell/src/palette/**`, `packages/shell/test/palette-find.test.ts`, `packages/shell/package.json`
- **Depends on:** CommandPalette (BW-07-C21), BW-07-06, Search (BW-07-C24) for the list of files
- **Acceptance:** 10,000 files are searched in under 50ms (test); letters found in the name beat letters found in the folder (test). Plus the Definition of Done.
- **Out of scope:** Search inside files (BW-07-C24)
- **Estimate:** S

### BW-07-08 · Palette parity test

- **Goal:** Whatever a button of the frame or the menu of a tab does, the palette does too.
- **Files touched:** `packages/shell/test/palette-parity.test.tsx`
- **Depends on:** BW-07-34
- **Acceptance:** The test reads the buttons and the menu as they are drawn, and names each one the palette lacks. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** XS

### BW-07-09 · Openers registry

- **Goal:** Map item types to viewers; opening a tree item creates or focuses a tab; preview tabs on single click. The tab carries `preview`; TabStrip draws it in italics (BW-07-11).
- **Files touched:** `packages/shell/src/registries/openers.ts`, `packages/shell/src/index.ts`, `packages/shell/test/openers-registry.test.ts`, `packages/shell/src/chrome/Workspace/open-item.test.ts`, `packages/shell/vitest.config.ts`
- **Depends on:** BW-02-08, BW-06-01
- **Acceptance:** Single click = preview, which the next preview replaces; double click = pinned; reopening focuses existing tab; an item never opens in a side group. Plus the Definition of Done.
- **Out of scope:** Viewers themselves (M9)
- **Estimate:** S

### BW-07-10 · TitleBar content

- **Goal:** The TitleBar as it comes back (BW-06-35 took it out while it was empty): what the case calls itself, and one field-like button that opens the palette. Breadcrumbs are left out (BW-07-C18), and so are layout buttons, which each group has in its own header.
- **Files touched:** `packages/shell/src/chrome/TitleBar/**`, `packages/shell/test/title-bar.test.tsx`, `docs/intake/replay-chrome.md`
- **Depends on:** Kbd (BW-07-C06)
- **Acceptance:** It is the banner, 44px high, with the case as the heading of the page; nothing stands in for a title that is not known (test); on a phone the button is its glass alone. Plus the Definition of Done.
- **Out of scope:** Mode switch (M13); putting it in the Frame (BW-07-34)
- **Estimate:** S

### BW-07-11 · dockview tab adapter

- **Goal:** Closed without being built. The tab strip and the menu of dockview are drawn from our tokens, so a second strip on top of them (TabStrip, BW-07-C22, with GroupActions, BW-07-C19) would add code and nothing to see. It opens again if a tab needs something the skin can't give.
- **Files touched:** `packages/shell/src/chrome/Workspace/tab-adapter.tsx`, `packages/shell/src/chrome/Workspace/index.tsx`
- **Depends on:** BW-02-08, TabStrip (BW-07-C22), GroupActions (BW-07-C19)
- **Acceptance:** No file of the workspace draws a tab strip of its own. Plus the Definition of Done.
- **Out of scope:** Drag behaviour (BW-07-12)
- **Estimate:** S

### BW-07-12 · Drag, drop and stack

- **Goal:** Drag any view's tab into any group, onto an edge to split, or onto a tab strip to stack, and drag a view from the bar to where it should stand. dockview does the dropping; its overlay is drawn from tokens.
- **Files touched:** `packages/shell/src/chrome/{ActivityBar,Workspace}/**`, `packages/themes/src/skins/dockview.css`, `apps/web/e2e/**`
- **Depends on:** BW-07-09, BW-07-13
- **Acceptance:** E2E (BW-07-20): a tab goes to an edge and splits, the files go onto another strip and leave no empty side, a view dragged from the bar lands where it is dropped, and one undo takes each back. Plus the Definition of Done.
- **Out of scope:** Drop zones beyond those of dockview
- **Estimate:** S

### BW-07-13 · Collapse to the activity bar

- **Goal:** The ActivityBar comes back to the Frame (BW-06-40 took it out while it was empty), as a bottom bar on mobile, and the workspace moves about by hand: a view closed goes to the bar and comes back where it was, at its place among the tabs and at its size. The right click of a tab has every action. The Inspector isn't in the bar: it comes and goes with a selection (BW-09-09).
- **Files touched:** `packages/shell/src/chrome/{ActivityBar,Workspace}/**`, `packages/shell/src/{Frame.tsx,Frame.module.css,index.ts}`, `packages/shell/src/layout/edge-toggles.ts` (removed), `packages/shell/test/**`, `packages/icons/src/{names.ts,sets/lucide.ts}` (the glyph of the button it replaces goes), `apps/web/src/**` (each case has its own layout), `apps/web/e2e/**`
- **Depends on:** BW-07-17, BW-07-18, ActivityBarItem (BW-07-C13)
- **Acceptance:** E2E: put a view away, reload, bring it back: the same group, place and size, with its state; the bar is 48px and the views have all the rest; on a phone it is under the views and switches them; nothing shows an empty strip when a side has no views left (tests). Plus the Definition of Done.
- **Out of scope:** Auto-hide on blur
- **Estimate:** S

### BW-07-14 · Maximise group

- **Goal:** A group fills the window; Escape or the same command gives the others back.
- **Files touched:** `packages/shell/src/layout/{maximise.ts,dock.ts}` (the parts of dockview the layout uses, as types)
- **Depends on:** BW-02-08
- **Acceptance:** E2E (BW-07-20): a group fills the window and every other is hidden; Escape returns every size exactly. Plus the Definition of Done.
- **Out of scope:** Zen mode
- **Estimate:** XS

### BW-07-15 · Floating groups

- **Goal:** Float a view over the workspace with `addFloatingGroup`, and put it back where it came from.
- **Files touched:** `packages/shell/src/layout/float.ts`, `packages/themes/src/skins/dockview.css` (a floating group kept its border in its size and grew by it at each visit)
- **Depends on:** BW-02-08
- **Acceptance:** E2E (BW-07-20): float the timeline, move it, reload, put it back: it stays where it was moved to, then returns to its place and size. Plus the Definition of Done.
- **Out of scope:** Multiple floating layers
- **Estimate:** S

### BW-07-16 · Popout windows (browser)

- **Goal:** Open a view in a browser window of its own with `addPopoutGroup`. The theme and the selection stay live in it, and closing it returns the view.
- **Files touched:** `packages/shell/src/layout/popout.ts`, `packages/shell/test/layout.test.ts`, `apps/web/public/popout.html`
- **Depends on:** BW-06-02
- **Acceptance:** E2E (BW-07-20): open the proof in a window, pick a claim there, and the Inspector of the first window shows it; close it, and the view is back; a change of theme reaches the window (test). Plus the Definition of Done.
- **Out of scope:** Native windows (M8)
- **Estimate:** M

### BW-07-17 · Layout envelope and migrations

- **Goal:** `{schema, dockview: toJSON(), hidden, lifted}` kept for each case under its name, and one controller that every layout action goes through, with twenty steps of undo. It is kept in localStorage: it is a few kilobytes, and it has to be read before the first frame, or the case would open one way and jump to another. Undo is ours, since the history of dockview is in its paid package.
- **Files touched:** `packages/shell/src/layout/{envelope.ts,hide-show.ts,layout.ts}`, `packages/shell/src/layout/migrations/*.ts`, `packages/shell/test/layout.test.ts`
- **Depends on:** BW-07-14, BW-07-15, BW-07-16
- **Acceptance:** An older envelope goes through each migration in turn (test); one that is broken, or from a newer version, opens the first arrangement without a crash (tests); E2E: arrange, reload, identical layout. Plus the Definition of Done.
- **Out of scope:** Cloud sync; a layout for each mode (M13); saying in a toast that a layout was lost (Toast isn't built)
- **Estimate:** M

### BW-07-18 · Layout commands and keybindings

- **Goal:** A command for every layout action: view.show/hide/toggle.<id>, view.close, group.splitRight/splitDown, group.moveLeft/Right/Up/Down, group.maximise, group.float, group.popout, layout.undo/redo, layout.reset. The keys are in `keybindings/defaults.json`.
- **Files touched:** `packages/shell/src/commands/layout.ts`, `packages/shell/src/keybindings/defaults.json`, `packages/shell/test/layout-commands.test.ts`, `packages/shell/src/index.ts` (its export line)
- **Depends on:** BW-07-04, BW-07-05, BW-07-17
- **Acceptance:** Every layout command has a key or a written reason for having none (test); undo and redo walk the last 20 layout changes (test). The palette lists them when it comes (BW-07-C15). Plus the Definition of Done.
- **Out of scope:** Mouse gestures
- **Estimate:** S

### BW-07-19 · Overlay allowlist check

- **Goal:** Two more fences in the boundary check instead of a tool of its own: a library that lays something over the workspace is imported only by the CommandPalette, Dialog, Menu and Popover folders of `ui`, and a drawer or sheet library by nothing.
- **Files touched:** `packages/config/depcruise.cjs`, `tools/lint-fixtures/run.mjs`
- **Depends on:** BW-02-03
- **Acceptance:** Importing `vaul`, or a Radix dialog outside those folders, fails with the file named, and a fixture proves each. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** XS

### BW-07-20 · Fluid layout acceptance suite

- **Goal:** One Playwright suite for the layout: put away, drag, split, stack, full screen, float, a window of its own, keys alone, a layout that can't be read, and all of it after a reload.
- **Files touched:** `apps/web/e2e/fluid.spec.ts`
- **Depends on:** BW-07-13
- **Acceptance:** All scenarios pass in Chromium; each ends on the layout as it is kept, not on pixels alone. Plus the Definition of Done.
- **Out of scope:** Firefox and Safari windows; swapping between two presets (M13)
- **Estimate:** S

BW-07-21 is part of part 1: Storm approved it on 2026-12-23, to be built before M8. It dates nothing in a case whose own table gives only whole days. BW-07-22 reads those, as Storm decided the same day.

### BW-07-21 · Transactions saved as files

- **Goal:** A case that holds the node's own answers (`getTransaction`, `jsonParsed`) shows what moved in them without anyone first writing a table. The graph read none of them.
- **Files touched:** `packages/case-model/src/graph/extract/{transactions.ts,index.ts}`, `packages/case-model/test/extract-transactions.test.ts`, `packages/case-model/src/graph/README.md`, `tools/conformance/**` (its report gives the index JSON too, which it had left out)
- **Depends on:** BW-05-13, BW-06-32
- **Acceptance:** The reader agrees with the Rust adapter: on the recorded mainnet answers in `crates/burn-core/tests/case-folder` it gives the transfers the Rust writer put in its tables, at the same positions (test); an answer alone, in its `result`, in a list or an object, or a line of `.jsonl` is read (tests); a transaction also in a table is one transfer (test); a failed transaction, one the node didn't decode, and an amount past what JSON keeps exactly are reported, never guessed (tests); Burn's own `receipts/` are left to the tables made from them (test); a full build and an incremental update agree (test); real cases, counts only: `pnpm conformance` reads every saved transaction that succeeded. Plus the Definition of Done.
- **Out of scope:** Asking a node for anything; decoding instructions the node left as data; what a program moved without a transfer instruction; reading `units` in Burn's own tables
- **Estimate:** M

### BW-07-22 · A whole day is a date

- **Goal:** A row that gives a day and no time (`2026-09-13`) counted as undated, so it was on no timeline. It is now read as seen some time that day, and nothing shows a time the case doesn't give.
- **Files touched:** `packages/case-model/src/graph/extract/{transfers.ts,note.ts,launches.ts}`, `packages/case-model/src/graph/README.md`, `packages/case-model/test/**`, `packages/viz/src/projections/**`, `packages/viz/src/views/{TimelineView,OperationMap,CampaignView}/**`, `packages/viz/test/**`
- **Depends on:** BW-07-21, BW-06-32
- **Acceptance:** A day in a transfer table, a transaction note or a launch list is seen from its first moment in WAT to its last in UTC, or as the day in WAT in a column named `date_wat`, and a day that doesn't exist is undated (tests); a time window that touches the day keeps the transfer (test); the map's trail and the crew view count it wherever that day allows, and never outside it (tests); the timeline and the crew view show the day and say no time is given (tests); a row with a time reads as before (golden files unchanged). Plus the Definition of Done.
- **Out of scope:** A range of days, a month or a year with no day; a zone written after a day; asking the chain for the exact time
- **Estimate:** S

BW-07-23 and BW-11-14 come from Storm's decision on 2026-12-24 about cases other investigators bring: open them, mark what names no transaction, keep it out of proof, and give it a way up.

### BW-07-23 · Reported transfers

- **Goal:** A transfer whose row names no transaction can't be checked against the chain, yet it was drawn and counted like one that can. It is now marked as reported: it opens and guides an investigation as before, it looks different in every view, each view says how many there are, and it is never evidence.
- **Files touched:** `packages/case-model/src/graph/{types.ts,query.ts,evidence-query.ts}`, `packages/case-model/src/graph/extract/transfers.ts`, `packages/case-model/src/graph/README.md`, `packages/case-model/test/**`, `packages/fixtures/test/**`, `packages/viz/src/projections/**`, `packages/viz/src/views/{GraphView,OperationMap,TimelineView,CampaignView}/**`, `packages/viz/test/**`, `packages/ui/src/atoms/Swatch/**` and `packages/ui/src/molecules/Legend/**` (a dashed line in the key), `apps/workshop/__vis__/**`
- **Depends on:** BW-07-22, BW-05-14
- **Acceptance:** A transfer or co-signing with no signature is reported, and one with a signature, or of a weaker tier, isn't (test); a row whose signature is blank is read, not skipped (test); an edge filter takes reported apart from observed (test); an evidence query never matches one, totals it or takes a path through it, and says how many it left out (tests); the map, the graph, the timeline and the crew view draw it differently and say how many there are (tests, story images); a link that sums several transfers is reported only when none names its transaction (test); a case with none looks as before (story images), and the index doesn't change (golden files). Plus the Definition of Done.
- **Out of scope:** Finding the transaction (BW-11-14); launches with no transaction; a new tier or a new colour
- **Estimate:** M

BW-07-24 comes from Storm on 2026-12-24 and 25: the left side had gone with the empty rail (BW-06-40), and the Explorer is the first thing to give it a use again. It is built before the rest of part 2, with BW-07-03, BW-07-C01, BW-07-C07, BW-07-C20 and BW-07-C23, on the terms of ADR-047.

### BW-07-24 · The Explorer in the workspace

- **Goal:** The left side comes back with something in it. The Explorer takes the left edge group of the default arrangement, and a file picked in it opens as a tab beside the map in the viewer that reads it. A button in the tab strip hides the left side and brings it back, as Ctrl+B does. The sample case hands its files to the page, so they can be read.
- **Files touched:** `packages/shell/src/chrome/Workspace/{index.tsx,Workspace.module.css}`, `packages/shell/src/{Frame.tsx,index.ts}`, `packages/shell/src/layout/{default-arrangement.ts,edge-toggles.ts}`, `packages/shell/test/**`, `packages/icons/src/{names.ts,sets/lucide.ts}` (the button's glyph), `packages/viewers/src/CodeViewer/CodeViewer.tsx` (a file's path over its text, since the tab has its name), `packages/config/stylelint.config.mjs` (`italic`, for a preview's tab), `apps/web/src/**`, `apps/web/e2e/**`
- **Depends on:** Explorer (BW-07-C23), BW-07-09, BW-09-01, BW-06-02
- **Acceptance:** A click on a file opens a preview tab in the centre, which the next one replaces, and a double click keeps it; the file on screen is the one marked in the Explorer; the text editor loads with the first file, not with the app; hiding the left side gives its room to the views and showing it brings it back as wide as it was; a click on the tab already in front never folds the side to an empty strip; the tab of a view has no close button until something can open it again (BW-07-13); on a phone the Explorer is a tab, and a file opened there is still open when the window is wide again; nothing on the map or graph gets slower. Plus the Definition of Done.
- **Out of scope:** The ActivityBar (BW-07-13), the tab strip of our own (BW-07-11), opening a folder (M16)
- **Estimate:** M

BW-07-25, BW-07-01 as it stands now, BW-09-11 and BW-09-C29 come from Storm's review of the first Explorer on 2026-12-25: the list in Cursor beat it, its icons should have colours and not be Material's, scrollbars should hide, and too many files did not open.

### BW-07-25 · A file list like an editor, and scrollbars out of the way

- **Goal:** The first Explorer was worse than the one in Cursor. The rows are now 22px and go edge to edge, a file's glyph stands in the column of the chevrons, the folders a row is in stay at the top while it is scrolled, lines show the depth, and a folder says how much it holds only when it is asked. Everywhere in the app a scrollbar shows only while the pointer is over what it scrolls.
- **Files touched:** `packages/ui/src/atoms/ScrollArea/**`, `packages/ui/src/molecules/TreeRow/**`, `packages/ui/src/organisms/FileTree/**`, `packages/shell/src/views/Explorer/**`, `packages/viz/src/views/{GraphView,WaterfallView}/*.module.css` and `packages/themes/src/skins/codemirror.ts` (they scroll by themselves), `apps/web/e2e/**`
- **Depends on:** BW-07-24, BW-07-01
- **Acceptance:** Up to five open folders are held at the top, and a click on one goes to it (test); the row the keys go to is never under them (test); a screen reader hears each folder once (test); with the pointer elsewhere no scrollbar shows in the file list, a pane, the text of a file or the waterfall (test, e2e); ten thousand files still scroll at p95 of 16.7 ms. Plus the Definition of Done.
- **Out of scope:** Renaming, dragging, and marks for a changed file (M11)
- **Estimate:** M

BW-07-26 and BW-07-27 come from Storm on 2026-12-26, on the first look at the layout: the pane quoted a report and could not open it, and the words and glyphs read as dusty brown.

### BW-07-26 · The pane opens the file

- **Goal:** The Inspector said where a thing is written and which notes name it, and a click only copied a path or changed the selection. Now a mention, a file a claim rests on and Written in open that file beside the map, at the line, with the line marked. An observation, a hypothesis or a note has a button for its own file at the top.
- **Files touched:** `packages/shell/src/views/Inspector/**`, `packages/shell/src/registries/openers.ts`, `packages/shell/test/workspace-items.test.tsx`, `packages/viewers/src/{types.ts,CodeViewer/**}`, `packages/ui/src/molecules/SubjectHeader/**`, `packages/icons/src/{names.ts,sets/lucide.ts}` (its glyph), `packages/themes/src/skins/codemirror.ts` (the marked line), `apps/web/src/views.tsx`, `apps/web/e2e/**`
- **Depends on:** BW-07-24, BW-09-10
- **Acceptance:** Each of the four opens the right file at the right line, and the selection stays (tests, e2e); a file already open goes to the line in the same tab (test); the line is marked until another is asked for, and nothing in the file changes (test); a pane that can't open files says where in words, and offers no button (test). Plus the Definition of Done.
- **Out of scope:** Links the other way, from a note to the map (BW-09-04); editing (M11)
- **Estimate:** S

### BW-07-27 · Neutral words on Burn Dark

- **Goal:** As more came on screen, the words and the glyphs of Burn Dark read as dusty brown. BW-09-08 had moved them from the neutral greys of the replay to sand, to lift them. They keep that lightness and lose the sand. The surfaces, the lines, the accent and every colour that says something stay.
- **Files touched:** `packages/tokens/src/color.ts`, `packages/themes/src/themes/burn-dark.json`, `apps/workshop/__vis__/**`, `apps/web/e2e/*-snapshots/**`
- **Depends on:** BW-09-08
- **Acceptance:** Every contrast pair of the theme still passes (test); no grey for words or glyphs in Burn Dark is more than a few steps from neutral; the other themes are as they were. Plus the Definition of Done.
- **Out of scope:** The surfaces; the accent
- **Estimate:** XS

BW-07-28 comes from Storm on 2026-12-27: the mark was meant to be the right orange and not grey, one view at a time, and the glyphs were generic.

### BW-07-28 · A bar that says where you are

- **Goal:** Every view on screen had a grey mark in the bar, so none stood out, and most of the glyphs were stock ones that did not say what their view does. Now one view is in use at a time: it is sunken, with the ember on the edge of the bar and on the solid part of its glyph. A file counts as the files, and a selection leaves the mark where it was. The seven views have glyphs of our own. A click brings a view into use, and a second one puts it away.
- **Files touched:** `packages/icons/src/{names.ts,registry.ts,glyph.ts,sets/**}`, `packages/icons/test/**`, `packages/ui/src/atoms/Icon/**`, `packages/ui/src/molecules/ActivityBarItem/**`, `packages/shell/src/chrome/{ActivityBar,Workspace}/**`, `packages/shell/src/layout/layout.ts`, `packages/shell/test/**`, `apps/web/e2e/**`, `apps/workshop/__vis__/**`
- **Depends on:** BW-07-13, BW-07-C13
- **Acceptance:** Whatever is on screen, at most one item is marked (test); a file in front marks the files, and the Inspector changes nothing (tests); a view on screen is never put away by the click that brings it into use (test); every glyph is drawn at 1.5px in the colour of its text, with one solid part (test); it reads in all three themes. Plus the Definition of Done.
- **Out of scope:** The other icons of the app (M20)
- **Estimate:** S

BW-07-29 comes from Storm on 2026-12-27, on seeing the new icons.

### BW-07-29 · Icons that move once

- **Goal:** When a view comes into use its icon moves, once and for 240 ms, in a way that says what the view is: the page rises, the branches draw out, the hub swells, the scales tip, the rocket leaves, the bot blinks, the clock goes round. Then it is still.
- **Files touched:** `packages/tokens/src/motion.ts`, `packages/tokens/test/**`, `packages/icons/src/sets/burn.ts`, `packages/icons/test/**`, `packages/ui/src/molecules/ActivityBarItem/**`
- **Depends on:** BW-07-28
- **Acceptance:** Each of the seven has a part that moves (test); every movement ends on the icon as drawn, and none repeats; with reduced motion nothing moves (test). Plus the Definition of Done.
- **Out of scope:** A bot that blinks while an agent is at work, which waits until the app can tell; movement on hover
- **Estimate:** XS

BW-07-30 comes from Storm on 2026-12-27: the icon already toggles the files.

### BW-07-30 · No label over the files

- **Goal:** The files had a tab with their name and a close button over them, which said and did what their item in the bar already does. A view alone at the left has no strip now, and one click on its item opens or closes it. With a second view there the tabs are back.
- **Files touched:** `packages/shell/src/chrome/Workspace/**`, `packages/shell/src/layout/layout.ts`, `packages/shell/src/views/Explorer/Explorer.module.css`, `packages/shell/test/**`, `apps/web/e2e/**`
- **Depends on:** BW-07-28
- **Acceptance:** Alone at the left, the files have no strip, after a reload too; a view dropped there brings the tabs, and they go when it leaves; one click on the item closes the files, whatever is in use (tests, e2e). Plus the Definition of Done.
- **Out of scope:** The strip of the timeline
- **Estimate:** XS

BW-07-31 comes from Storm on 2026-12-27, on the second look at the bar.

### BW-07-31 · The view in use joins its pane

- **Goal:** The sunken item stood apart from what it opens, and its mark ran the whole height. It is raised to the surface of the panes now and covers the line between them, its mark is as tall as the glyph and cut in stripes, and the other glyphs are dimmer. The map has a folded map with the way of the money across it, since ember at the end of the old one read as a tail, and the scales of the proof are level.
- **Files touched:** `packages/tokens/src/opacity.ts`, `packages/tokens/test/**`, `packages/themes/test/**`, `packages/icons/src/sets/burn.ts`, `packages/icons/test/**`, `packages/ui/src/molecules/ActivityBarItem/**`, `packages/shell/src/chrome/ActivityBar/**`, `apps/web/e2e/*-snapshots/**`, `apps/workshop/__vis__/**`
- **Depends on:** BW-07-29, BW-07-30
- **Acceptance:** No line stands between the view in use and the files; a glyph at rest keeps a contrast of 3 to 1 in the three themes (test); hover and focus bring a glyph to full strength; every glyph has a part that carries the mark, and one that moves (tests). Plus the Definition of Done.
- **Out of scope:** The glyph of the campaign, which Storm is still weighing
- **Estimate:** XS

BW-07-32 comes from Storm on 2026-12-27: the drawing before the folded map was closer to what the map shows.

### BW-07-32 · The map goes out to its wallets again

- **Goal:** The folded map said less about this view than the drawing it replaced: one source going out to several wallets. That drawing is back, with a plain source, and the ember on the way to one wallet, as on a path picked on the map.
- **Files touched:** `packages/icons/src/sets/burn.ts`, `packages/icons/test/**`, `packages/ui/src/molecules/ActivityBarItem/**`, `apps/web/e2e/*-snapshots/**`, `apps/workshop/__vis__/**`
- **Depends on:** BW-07-31
- **Acceptance:** The source carries no ember; the way runs out and its wallet swells when the map comes into use, and nothing moves with reduced motion; the glyph has a part that carries the mark, and one that moves (tests). Plus the Definition of Done.
- **Out of scope:** The glyph of the campaign, which Storm is still weighing
- **Estimate:** XS

BW-07-33 comes from Storm on 2026-12-27: the moving mark, as it is on the replay.

### BW-07-33 · Burn at the foot of the bar

- **Goal:** The mark the replay has at the foot of its rail, with the same loop: it leans in, narrows its eyes and draws on its pipe. Its colours are those of the theme, a little below full strength, so it does not draw the eye from the case.
- **Files touched:** `packages/shell/src/chrome/ActivityBar/**`, `packages/shell/test/**`, `packages/tokens/src/motion.ts`, `packages/tokens/test/**`, `docs/intake/burn-mark.md`, `apps/web/e2e/*-snapshots/**`
- **Depends on:** BW-07-13
- **Acceptance:** The shapes and the loop are those of the intake note; it reads on the dark and the light themes; with reduced motion it is still; it is hidden from assistive technology, takes no click and is not shown on a phone (test); panning the map is no slower with it. Plus the Definition of Done.
- **Out of scope:** The poses that follow the evidence, a link to the landing, the title bar (BW-07-10)
- **Estimate:** S

BW-07-34 puts together what BW-07-07, BW-07-10 and BW-07-C24 build, so that each of them stays in its own files.

### BW-07-34 · Finding things in the workspace

- **Goal:** The title bar stands over the workspace, and the palette and the search are in it. Ctrl+K has every command, Ctrl+P every file, and Ctrl+Shift+F the text inside them. Search shares the left side with the files, one at a time, and waits in the bar until it is asked for. A layout kept before there was a search comes back as it was.
- **Files touched:** `packages/shell/src/{Frame.tsx,Frame.module.css,index.ts}`, `packages/shell/src/commands/{layout.ts,theme.ts}`, `packages/shell/src/keybindings/defaults.json`, `packages/shell/src/layout/{layout.ts,default-arrangement.ts}`, `packages/shell/src/chrome/{ActivityBar,Workspace}/index.tsx`, `packages/shell/test/{activity-bar,workspace-items}.test.tsx`, `packages/shell/test/{layout-commands,views-registry}.test.ts`, `packages/viewers/src/index.ts` (`gunzip`, for packed files), `apps/web/src/{views.tsx,App.test.tsx}`, `apps/web/e2e/{finding,workspace,mobile}.spec.ts`, `apps/web/e2e/{frame,theme-picker}.spec.ts-snapshots/**`
- **Depends on:** BW-07-07, BW-07-10, Search (BW-07-C24)
- **Acceptance:** By keys alone a file is found and opened, a command is run, and words are found inside a file, which opens there (e2e); Escape leaves everything as it was (e2e); a layout kept without the search keeps its arrangement (e2e); the dot in the bar marks only a view that was put away (test); the search loads nothing until it is opened. Plus the Definition of Done.
- **Out of scope:** Replacing text; searching more than one case; the mode switch (M13)
- **Estimate:** M

## Component tickets

### BW-07-C01 · FileIcon (atom)

- **Goal:** The glyph for a file, in the colour of its kind, or for a folder.
- **Files touched:** `packages/ui/src/atoms/FileIcon/{FileIcon.tsx,FileIcon.module.css,FileIcon.test.tsx,FileIcon.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/icons/src/{names.ts,index.ts,sets/lucide.ts,file-icons/resolve.ts}` (the glyphs, and which file gets which), `packages/icons/test/**`
- **Depends on:** Icon (BW-03-C03), BW-03-08; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-07-C02 · StatusDot (atom)

- **Goal:** A `--dot-size` (6px) state dot. No animation.
- **Files touched:** `packages/ui/src/atoms/StatusDot/{StatusDot.tsx,StatusDot.module.css,StatusDot.test.tsx,StatusDot.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** XS

### BW-07-C03 · Spinner (atom)

- **Goal:** A `--spinner-sm` or `--spinner-md` (12 or 16px) activity indicator. Reduced motion shows a static ring.
- **Files touched:** `packages/ui/src/atoms/Spinner/{Spinner.tsx,Spinner.module.css,Spinner.test.tsx,Spinner.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for loading plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** XS

### BW-07-C04 · Skeleton (atom)

- **Goal:** A placeholder block while loading.
- **Files touched:** `packages/ui/src/atoms/Skeleton/{Skeleton.tsx,Skeleton.module.css,Skeleton.test.tsx,Skeleton.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for loading plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** XS

### BW-07-C05 · Button (atom)

- **Goal:** A text button.
- **Files touched:** `packages/ui/src/atoms/Button/{Button.tsx,Button.module.css,Button.test.tsx,Button.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled, loading plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-07-C06 · Kbd (atom)

- **Goal:** Keys that do what stands beside them, one chip a key, named as on this machine.
- **Files touched:** `packages/ui/src/atoms/Kbd/{Kbd.tsx,Kbd.module.css,Kbd.test.tsx,Kbd.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** XS

### BW-07-C07 · TreeRow (molecule)

- **Goal:** One row of the tree: indent, a chevron or a FileIcon, the name, and what stands at the end when it is asked.
- **Files touched:** `packages/ui/src/molecules/TreeRow/{TreeRow.tsx,TreeRow.module.css,TreeRow.test.tsx,TreeRow.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** FileIcon (BW-07-C01), Icon (BW-03-C03), Text (BW-02-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-07-C08 · ListRow (molecule)

- **Goal:** A generic row: icon, primary and secondary text, trailing meta.
- **Files touched:** `packages/ui/src/molecules/ListRow/{ListRow.tsx,ListRow.module.css,ListRow.test.tsx,ListRow.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Text (BW-02-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-07-C09 · EmptyState (molecule)

- **Goal:** Icon, one-line title, body and an optional action. Used by every pane.
- **Files touched:** `packages/ui/src/molecules/EmptyState/{EmptyState.tsx,EmptyState.module.css,EmptyState.test.tsx,EmptyState.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Text (BW-02-C02), Button (BW-07-C05); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for empty plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-07-C10 · ErrorState (molecule)

- **Goal:** Icon, title, copyable error detail and a retry action.
- **Files touched:** `packages/ui/src/molecules/ErrorState/{ErrorState.tsx,ErrorState.module.css,ErrorState.test.tsx,ErrorState.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Text (BW-02-C02), Button (BW-07-C05), Mono (BW-02-C03); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-07-C11 · LoadingState (molecule)

- **Goal:** Skeleton rows. Shows a label only after 300ms, to avoid flashing.
- **Files touched:** `packages/ui/src/molecules/LoadingState/{LoadingState.tsx,LoadingState.module.css,LoadingState.test.tsx,LoadingState.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Skeleton (BW-07-C04), Text (BW-02-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for loading plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-07-C12 · Menu (molecule)

- **Goal:** Radix dropdown and context menus. Exports Menu, ContextMenu, MenuItem, MenuCheckboxItem, MenuSeparator and MenuSub.
- **Files touched:** `packages/ui/src/molecules/Menu/{Menu.tsx,Menu.module.css,Menu.test.tsx,Menu.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Text (BW-02-C02), Kbd (BW-07-C06), Separator (BW-02-C04); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, disabled plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-07-C13 · ActivityBarItem (molecule)

- **Goal:** One view in the ActivityBar: its glyph, a mark while it is the one in use, a dot when it is put away; draggable onto the Workspace.
- **Files touched:** `packages/ui/src/molecules/ActivityBarItem/{ActivityBarItem.tsx,ActivityBarItem.module.css,ActivityBarItem.test.tsx,ActivityBarItem.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Tooltip (BW-03-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-07-C14 · SearchField (molecule)

- **Goal:** TextInput plus a search icon, clear button and a Kbd hint. How a search is going is said beside its results.
- **Files touched:** `packages/ui/src/molecules/SearchField/{SearchField.tsx,SearchField.module.css,SearchField.test.tsx,SearchField.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table), `packages/ui/src/atoms/TextInput/{TextInput.tsx,README.md}` (`ref` and `onKeyDown`)
- **Depends on:** TextInput (BW-06-C03), IconButton (BW-06-C02), Kbd (BW-07-C06); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-07-C15 · CommandItem (molecule)

- **Goal:** A row of the palette: a command or a file, the letters typed marked in its title, and its keys.
- **Files touched:** `packages/ui/src/molecules/CommandItem/{CommandItem.tsx,CommandItem.module.css,CommandItem.test.tsx,CommandItem.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), FileIcon (BW-07-C01), Kbd (BW-07-C06); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, active, disabled plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-07-C16 · Popover (molecule)

- **Goal:** A Radix popover with our surface level 3.
- **Files touched:** `packages/ui/src/molecules/Popover/{Popover.tsx,Popover.module.css,Popover.test.tsx,Popover.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Surface (BW-02-C01); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, focus plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-07-C17 · TabItem (molecule)

- **Goal:** A view tab: icon, title, dirty dot, close button, italic preview state. Draggable to any group.
- **Files touched:** `packages/ui/src/molecules/TabItem/{TabItem.tsx,TabItem.module.css,TabItem.test.tsx,TabItem.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** FileIcon (BW-07-C01), Icon (BW-03-C03), Text (BW-02-C02), IconButton (BW-06-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-07-C18 · Breadcrumbs (molecule)

- **Goal:** Closed without being built. A tab names its file and its tooltip has the whole path, the Explorer marks the file on screen, and the palette goes to any other, so a trail across the top would say the same thing a fourth time.
- **Files touched:** none of its own
- **Depends on:** Text (BW-02-C02), Icon (BW-03-C03), Menu (BW-07-C12); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-07-C19 · GroupActions (molecule)

- **Goal:** Buttons in a group header: split, maximise, float, pop out, more (menu). Each one runs a layout command.
- **Files touched:** `packages/ui/src/molecules/GroupActions/{GroupActions.tsx,GroupActions.module.css,GroupActions.test.tsx,GroupActions.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** IconButton (BW-06-C02), Menu (BW-07-C12); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, disabled plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-07-C20 · FileTree (organism)

- **Goal:** A tree of files that draws only the rows in view, moved through with the keys of VS Code and a type-ahead. The folders a row is in stay at the top.
- **Files touched:** `packages/ui/src/organisms/FileTree/{FileTree.tsx,FileTree.module.css,FileTree.test.tsx,FileTree.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table), `packages/ui/src/organisms/FileTree/{rows.ts,rows.test.ts}` (the open rows, and where each key goes), `packages/ui/vitest.config.ts` (it ran only `.test.tsx`, so `useCapped.test.ts` never ran)
- **Depends on:** ScrollArea (BW-02-C05), TreeRow (BW-07-C07); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** L

### BW-07-C21 · CommandPalette (organism)

- **Goal:** Type a few letters, press Enter (cmdk in a Radix dialog). It shows groups of items; whoever opens it does the finding.
- **Files touched:** `packages/ui/src/organisms/CommandPalette/{CommandPalette.tsx,CommandPalette.module.css,CommandPalette.test.tsx,CommandPalette.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** CommandItem (BW-07-C15), Text (BW-02-C02), VisuallyHidden (BW-02-C06); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, active, loading, empty, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring; Focus goes back to where it was before the pick is done. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** M

### BW-07-C22 · TabStrip (organism)

- **Goal:** The custom dockview tab header: overflow menu, scroll, drag affordance, and the GroupActions slot.
- **Files touched:** `packages/ui/src/organisms/TabStrip/{TabStrip.tsx,TabStrip.module.css,TabStrip.test.tsx,TabStrip.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** TabItem (BW-07-C17), IconButton (BW-06-C02), Menu (BW-07-C12), GroupActions (BW-07-C19); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** M

### BW-07-C23 · Explorer (view)

- **Goal:** The case's files as a tree, from the active CaseSource.
- **Files touched:** `packages/shell/src/views/Explorer/{Explorer.tsx,Explorer.module.css,Explorer.test.tsx,Explorer.stories.tsx,index.ts,README.md}`, export line in `packages/shell/src/views/index.ts`, `packages/shell/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table), `packages/shell/src/views/Explorer/{tree.ts,tree.test.ts}` (paths into a tree)
- **Depends on:** FileTree (BW-07-C20), EmptyState (BW-07-C09), ErrorState (BW-07-C10), LoadingState (BW-07-C11), BW-06-01; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; Lists the fixture case, and again when a file comes or goes; a click opens a preview and a double click keeps it; which folders are open and how far it is scrolled survive the view unmounting. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-07-C24 · Search (view)

- **Goal:** Words, an address or an amount, found in the names and the text of every file of the open case, grouped by file, notes first.
- **Files touched:** `packages/shell/src/views/Search/{Search.tsx,Search.module.css,Search.test.tsx,Search.stories.tsx,index.ts,README.md}`, export line in `packages/shell/src/views/index.ts`, `packages/shell/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table), `packages/shell/src/views/Search/{find.ts,find.test.ts}` (the finding, in turns of 8ms), `packages/shell/src/files/useEntries.ts` and `packages/shell/src/views/Explorer/Explorer.tsx` (the list of files, shared with the Explorer)
- **Depends on:** SearchField (BW-07-C14), FileIcon (BW-07-C01), ScrollArea (BW-02-C05), EmptyState (BW-07-C09), ErrorState (BW-07-C10); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, active, empty, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring; First results within 100ms of a pause in the typing on the sample case, shown while the rest is read, with no task over 50ms; Enter opens at the match; it says which files it could not search. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S
