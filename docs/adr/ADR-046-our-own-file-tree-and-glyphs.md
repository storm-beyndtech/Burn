# ADR-046: The file tree is ours, and files take our own glyphs

- **Status:** proposed 2026-12-25 (would supersede ADR-016, and the file-icon half of ADR-006)
- **Date:** 2026-12-25
- **Deciders:** Storm (Victor Nwachukwu)

## Context
ADR-016 chose react-arborist for the Explorer, and ADR-006 the Material Icon Theme for its files. Neither is installed yet. Three things have changed since November.

**What the tree has to do is smaller than what we planned for.** `CaseSource.list()` gives every path at once, so nothing loads folder by folder. Burn never renames or drags a file (the case is read-only until M11), and one file opens at a time. What is left is a flat list of the open rows, all the same height, and about a dozen keys.

**What react-arborist brings is larger.** Version 5.3.1 (npm, read 2026-12-25) depends on redux, react-window and dnd-kit's utilities, and asks for `@dnd-kit/core` beside it. Those serve editing and dragging. They would ship in the app for parts we'd turn off.

**Colour has a meaning now.** Since BW-09-08, hue is money and light is proof. Material's icons carry their own colours, the same in every theme, so they would be the loudest thing on screen, would mean nothing, and could not follow a theme an analyst makes.

## Decision
- **The tree is our own code** inside `ui/organisms/FileTree`. It draws the rows in view from a flat list of a fixed row height. The keyboard focus stays on the tree itself and `aria-activedescendant` names the row, so closing a folder or scrolling a row away can't lose it: that was the edge case ADR-016 worried about.
- **Files and folders take glyphs from our one icon set**, by kind: a note, a table, data, a script, a picture, a receipt, anything else. They draw in the theme's icon colour.

## Alternatives considered
- **react-arborist, as ADR-016 says.** Less code of ours to keep. Its props would fit behind the same `FileTree`, so this can still be changed without touching the Explorer.
- **@headless-tree/react.** No look of its own, but still a dependency for a list we can flatten in a few lines.
- **Material icons drawn in one colour.** Many of them are told apart only by colour.

## Consequences
- No new dependency for the Explorer.
- We keep the keyboard behaviour ourselves. BW-07-03 tests every key.
- Several files at once, renaming and dragging aren't there. If M11 or M16 needs them, weigh react-arborist again.
- If Storm refuses the glyphs, BW-07-01 and BW-07-02 go ahead as written and `FileIcon` draws from them. If they are accepted, those two tickets close.
