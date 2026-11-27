# ADR-007: Our own token build over Style Dictionary

- **Status:** accepted
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
Tokens must be typed in TS, emitted as CSS variables and readable by canvas code.

## Decision
`packages/tokens/src/*.ts` is the source. A ~100-line `scripts/build.ts` emits `tokens.css`, `tokens.js` and `tokens.d.ts`.

## Alternatives considered
Style Dictionary (Apache-2.0; powerful, but config-heavy for one output set), Tailwind config as tokens (ties us to Tailwind).

## Consequences
Easy to read and test. If we ever need Figma Tokens or more platforms, we can move to Style Dictionary.
