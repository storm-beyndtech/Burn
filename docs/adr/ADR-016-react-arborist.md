# ADR-016: react-arborist for the tree

- **Status:** superseded by ADR-047 (2026-12-27)
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
The Explorer needs virtualisation, keyboard parity with VS Code and lazy children.

## Decision
react-arborist (MIT) inside `ui/organisms/FileTree`, rendering our TreeRow.

## Alternatives considered
@headless-tree/react (good headless option; a fallback), @pierre/trees (Solid side of the fork), our own (keyboard edge cases).

## Consequences
Fast at 10k rows, and the row look is fully ours.
