# ADR-047: The file tree is ours, and files take Seti's icons

- **Status:** accepted 2026-12-27 (proposed 2026-12-25, revised the same day after Storm's review). Supersedes ADR-016, and the file-icon half of ADR-006
- **Date:** 2026-12-25
- **Deciders:** Storm (Victor Nwachukwu)

## Context
ADR-016 chose react-arborist for the Explorer, and ADR-006 the Material Icon Theme for its files. Neither is installed yet. Three things have changed since November.

**What the tree has to do is smaller than what we planned for.** `CaseSource.list()` gives every path at once, so nothing loads folder by folder. Burn never renames or drags a file (the case is read-only until M11), and one file opens at a time. What is left is a flat list of the open rows, all the same height, and about a dozen keys.

**What react-arborist brings is larger.** Version 5.3.1 (npm, read 2026-12-25) depends on redux, react-window and dnd-kit's utilities, and asks for `@dnd-kit/core` beside it. Those serve editing and dragging. They would ship in the app for parts we'd turn off.

**Storm has seen a list without colours, and it lost.** The first form of this ADR gave files grey glyphs from our UI set, because on the map hue means money. Storm put it beside the list in Cursor on 2026-12-25: Cursor's was better, a list of files is free to have its own colours, and Material's icons are not wanted.

## Decision
- **The tree is our own code** inside `ui/organisms/FileTree`. It draws the rows in view from a flat list of a fixed row height. The keyboard focus stays on the tree itself and `aria-activedescendant` names the row, so closing a folder or scrolling a row away can't lose it: that was the edge case ADR-016 worried about.
- **Files take their glyphs from Seti** (MIT), the icons VS Code and Cursor start with, so an analyst knows them already. Only the 25 for the kinds of file a case holds come in, as paths. The intake note is [seti-icons](../intake/seti-icons.md).
- **Their colours are tokens.** Seti has one set of colours for dark and one for light; we take those as the values of eight `--file-*` tokens, darkened in the light theme where they missed 3:1. A theme can set its own.
- **Those colours stay on file icons.** Everywhere else hue is money and light is proof.

## Alternatives considered
- **react-arborist, as ADR-016 says.** Less code of ours to keep. Its props would fit behind the same `FileTree`, so this can still be changed without touching the Explorer.
- **@headless-tree/react.** No look of its own, but still a dependency for a list we can flatten in a few lines.
- **Material Icon Theme, as ADR-006 says.** Wider coverage, but its icons carry their colours inside them, so no theme could change them, and Storm doesn't want them.
- **Our own glyphs in one colour.** Built first, and refused.

## Consequences
- No new dependency for the Explorer. Seti is artwork we carry, like the fonts, with its notice in `NOTICE.md`.
- ADR-030 lets licensed assets in unchanged. These are the same shapes with their numbers rounded, and the wide ones moved to sit in the middle: the intake note says so.
- We keep the keyboard behaviour ourselves. BW-07-03 tests every key.
- Several files at once, renaming and dragging aren't there. If M11 or M16 needs them, weigh react-arborist again.
- BW-07-01 takes the Seti subset instead of Material's. BW-07-02, the switch between two sets, closes.
