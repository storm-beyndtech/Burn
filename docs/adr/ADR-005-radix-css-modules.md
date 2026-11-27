# ADR-005: Radix primitives + CSS Modules over Tailwind and installed shadcn

- **Status:** accepted
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
Agents drift by typing arbitrary values. We need accessible primitives and styling that can only use tokens.

## Decision
Radix primitives wrapped by our atoms and molecules. Styles in CSS Modules with stylelint `declaration-strict-value`. shadcn/ui is a reference for composition patterns only (MIT); we don't install it.

## Alternatives considered
Tailwind + shadcn (arbitrary values like `p-[13px]` defeat the token rule), Kobalte (Solid only), Ark UI (fine, smaller community).

## Consequences
Raw values become a lint error, and styles are colocated and scoped. It's a little more typing than utility classes.
