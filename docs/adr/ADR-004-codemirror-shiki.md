# ADR-004: CodeMirror 6 + Shiki over Monaco

- **Status:** accepted; ADR-048 (2026-12-28) drops Shiki, CodeMirror stays
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
We mostly read files and lightly edit notes, and the app must work on phones and theme cleanly.

## Decision
CodeMirror 6 for interactive viewers, Shiki for static highlighting (Markdown code blocks). One syntax token set drives both.

## Alternatives considered
Monaco (several MB, workers, awkward theming, poor mobile), Prism or highlight.js (weaker grammars).

## Consequences
Small and modular, accessible, used by Obsidian and Replit. Shiki uses VS Code's TextMate grammars, so code looks like it does in VS Code. Monaco can be added later as an optional viewer.
