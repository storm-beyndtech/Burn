# ADR-015: cmdk for the palette, one command registry

- **Status:** accepted
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
Keyboard-first use needs one place where every action lives.

## Decision
cmdk (MIT) renders CommandPalette. Every action is a registry entry, read by palette, menus, toolbars and keybindings. fuzzysort handles file quick-open.

## Alternatives considered
kbar (fine, less flexible), building our own (focus and a11y edge cases).

## Consequences
Every action can be found and has a keyboard path, and a parity test enforces it.
