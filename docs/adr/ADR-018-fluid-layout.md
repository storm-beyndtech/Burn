# ADR-018: Fluid layout: one dockview layout tree for the whole workspace

- **Status:** accepted
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
Coding agents keep building fixed sidebars, drawers and slide-overs and calling them panels. Investigators need to arrange views for the task at hand: graph beside map, inspector popped out on a second screen, timeline under everything.

## Decision
Three fixed bars (TitleBar, ActivityBar, StatusBar) around one dockview instance, the Workspace. Every view is a panel in that tree and can be dragged into any group, split, stacked, collapsed to the ActivityBar, maximised, floated or popped out (a browser window now, a Tauri window from M22). The old sidebar, dock and inspector "regions" become the default arrangement JSON. Layout is saved as a versioned envelope (`toJSON()` plus hidden views and popouts) per case and per mode, with numbered migrations. View UI state lives in a view-state store, so hiding a view keeps its state. Every layout action is a command with a keybinding. Drawers, sheets and slide-overs are banned by a CI allowlist check. react-resizable-panels is removed.

## Alternatives considered
Fixed regions with react-resizable-panels (the previous plan; panels can't move, so agents bolt on drawers), FlexLayout (fewer features: no popout parity, less active), golden-layout (dated), our own tree (months of drag-and-drop edge cases).

## Consequences
The user owns the layout, and the code can't assume where a view lives, so every view must work in every placement (tested). It costs more e2e testing and a migration discipline. This partly supersedes ADR-003: dockview stays and grows to the whole workspace.
