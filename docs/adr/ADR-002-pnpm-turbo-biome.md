# ADR-002: pnpm workspaces + Turborepo + Biome

- **Status:** accepted
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
Many small packages need fast, cached builds and one consistent lint/format.

## Decision
pnpm workspaces (strict, isolated node_modules), Turborepo for task caching, Biome for lint and format.

## Alternatives considered
Bun (the fork; less mature workspace tooling on Windows), Nx (heavier), ESLint + Prettier (two tools, slower).

## Consequences
Phantom dependencies are impossible under pnpm, CI is cached, and lint runs in milliseconds. Biome has fewer plugins than ESLint, so the import boundaries live in dependency-cruiser (ADR-014).
